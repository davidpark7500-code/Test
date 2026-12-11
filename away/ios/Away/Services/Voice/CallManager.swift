import AVFoundation
import CallKit
import Foundation
import PushKit

/// Owns everything about calls on this iPad that doesn't depend on the telephony provider:
///  - PushKit VoIP registration (so the provider can wake the app when a call arrives)
///  - CallKit, so incoming calls behave like real phone calls (system banner, lock screen, audio session)
///  - the call state the UI shows
/// Provider-specific work (Twilio today) is delegated to a `VoiceProvider`.
///
/// All callbacks are delivered on the main queue.
final class CallManager: NSObject, ObservableObject {

    enum Registration: Equatable {
        case notStarted
        case waitingForPushToken
        case registering
        case registered(at: Date)
        case failed(String)
    }

    enum Phase: Equatable {
        case idle
        /// Incoming call ringing on this iPad.
        case ringing(CallInfo)
        /// Answered incoming call, or outgoing call being placed.
        case connecting(CallInfo)
        /// Outgoing call ringing at the other end.
        case dialing(CallInfo)
        case active(CallInfo, since: Date)
        case reconnecting(CallInfo, since: Date)

        var info: CallInfo? {
            switch self {
            case .idle: return nil
            case let .ringing(i), let .connecting(i), let .dialing(i): return i
            case let .active(i, _), let .reconnecting(i, _): return i
            }
        }
    }

    @Published private(set) var registration: Registration = .notStarted
    @Published private(set) var phase: Phase = .idle
    @Published private(set) var isMuted = false
    @Published private(set) var isOnSpeaker = true

    /// Fetches fresh short-lived voice credentials from our server.
    var credentialsProvider: (() async throws -> VoiceCredentials)?
    /// Called when a call ends or a ringing call is cancelled, e.g. to refresh the call log.
    var onCallEnded: (() -> Void)?
    /// Looks up a contact name for a number (the iPad's own contacts).
    var nameResolver: ((String?) -> String?)?
    /// Set when an outgoing call can't be placed, for the UI to show.
    @Published var lastCallError: String?

    private static let providerKey = "voiceProvider"

    private var voice: VoiceProvider
    private let provider: CXProvider
    private let callController = CXCallController()
    private var pushRegistry: PKPushRegistry?
    private var voipToken: Data?
    private var lastCredentials: VoiceCredentials?

    private var infos: [UUID: CallInfo] = [:]
    private var locallyEnded: Set<UUID> = []
    private var pendingPushCompletions: [() -> Void] = []
    private var refreshTimer: Timer?

    override init() {
        // Use the provider the server reported last time (a VoIP push can arrive before we can ask it).
        let saved = UserDefaults.standard.string(forKey: Self.providerKey) ?? TwilioVoiceProvider.name
        voice = makeVoiceProvider(named: saved) ?? TwilioVoiceProvider()

        let config = CXProviderConfiguration()
        config.maximumCallGroups = 1
        config.maximumCallsPerCallGroup = 1
        config.supportsVideo = false
        config.supportedHandleTypes = [.phoneNumber, .generic]
        config.includesCallsInRecents = true
        provider = CXProvider(configuration: config)
        super.init()
        voice.delegate = self
        provider.setDelegate(self, queue: nil)
    }

    /// Call once the iPad is paired. Safe to call more than once.
    func start() {
        if pushRegistry == nil {
            let registry = PKPushRegistry(queue: .main)
            registry.delegate = self
            registry.desiredPushTypes = [.voIP]
            pushRegistry = registry
            registration = .waitingForPushToken
        }
        // Credentials last ~12h and providers drop idle registrations; re-register regularly.
        refreshTimer?.invalidate()
        refreshTimer = Timer.scheduledTimer(withTimeInterval: 4 * 60 * 60, repeats: true) { [weak self] _ in
            self?.registerForCalls()
        }
        registerForCalls()
    }

    /// Stops ringing on this iPad (used when unpairing).
    func stop() {
        refreshTimer?.invalidate()
        if let creds = lastCredentials, let voipToken { voice.unregister(credentials: creds, pushToken: voipToken) }
        registration = .notStarted
    }

    func registerForCalls() {
        guard let voipToken else {
            if pushRegistry != nil { registration = .waitingForPushToken }
            return
        }
        guard let credentialsProvider else { return }
        registration = .registering
        Task { @MainActor in
            do {
                let creds = try await credentialsProvider()
                try switchProviderIfNeeded(to: creds.provider)
                lastCredentials = creds
                try await voice.register(credentials: creds, pushToken: voipToken)
                registration = .registered(at: Date())
            } catch {
                registration = .failed(error.localizedDescription)
            }
        }
    }

    /// The server is the source of truth for which provider runs the house number.
    private func switchProviderIfNeeded(to name: String) throws {
        guard name != type(of: voice).name else { return }
        guard phase == .idle else { return } // never swap mid-call; next refresh will do it
        guard let next = makeVoiceProvider(named: name) else { throw VoiceProviderError.unsupported(name) }
        voice.delegate = nil
        voice = next
        voice.delegate = self
        UserDefaults.standard.set(name, forKey: Self.providerKey)
    }

    // MARK: - Actions from the in-app UI (all routed through CallKit so the system stays in sync)

    /// Calls `number` (E.164) from the house number.
    func startCall(to number: String) {
        guard phase == .idle else { lastCallError = "Finish the current call first."; return }
        lastCallError = nil
        var info = CallInfo.outgoing(id: UUID(), to: number)
        info.contactName = nameResolver?(number)
        infos[info.id] = info
        let handle = CXHandle(type: .phoneNumber, value: number)
        let action = CXStartCallAction(call: info.id, handle: handle)
        action.isVideo = false
        callController.request(CXTransaction(action: action)) { [weak self] error in
            DispatchQueue.main.async {
                guard let self else { return }
                if let error {
                    self.infos.removeValue(forKey: info.id)
                    self.lastCallError = "Couldn't start the call: \(error.localizedDescription)"
                } else {
                    self.phase = .connecting(info)
                    let update = CXCallUpdate()
                    update.remoteHandle = handle
                    update.localizedCallerName = info.callerDisplay
                    update.hasVideo = false
                    self.provider.reportCall(with: info.id, updated: update)
                }
            }
        }
    }

    func answer() {
        guard case let .ringing(info) = phase else { return }
        request(CXAnswerCallAction(call: info.id))
    }

    /// Declines a ringing call (caller goes to voicemail) or hangs up an active one.
    func end() {
        guard let info = phase.info else { return }
        request(CXEndCallAction(call: info.id))
    }

    func toggleMute() {
        guard let info = phase.info else { return }
        request(CXSetMutedCallAction(call: info.id, muted: !isMuted))
    }

    /// Touch-tones for phone menus ("press 1 for…").
    func sendDigits(_ digits: String) {
        guard let info = phase.info else { return }
        request(CXPlayDTMFCallAction(call: info.id, digits: digits, type: .singleTone))
    }

    func toggleSpeaker() {
        isOnSpeaker.toggle()
        voice.setSpeaker(isOnSpeaker)
    }

    private func request(_ action: CXAction) {
        callController.request(CXTransaction(action: action)) { error in
            if let error { NSLog("[Away] CallKit request failed: \(error.localizedDescription)") }
        }
    }

    private func finishPendingPushes() {
        let completions = pendingPushCompletions
        pendingPushCompletions.removeAll()
        completions.forEach { $0() }
    }

    private func cleanUp(_ uuid: UUID) {
        infos.removeValue(forKey: uuid)
        locallyEnded.remove(uuid)
        if phase.info?.id == uuid {
            phase = .idle
            isMuted = false
        }
        onCallEnded?()
    }
}

// MARK: - PushKit

extension CallManager: PKPushRegistryDelegate {
    func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
        guard type == .voIP else { return }
        voipToken = pushCredentials.token
        registerForCalls()
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        guard type == .voIP else { return }
        if let creds = lastCredentials, let voipToken { voice.unregister(credentials: creds, pushToken: voipToken) }
        voipToken = nil
        registration = .waitingForPushToken
    }

    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload,
                      for type: PKPushType, completion: @escaping () -> Void) {
        guard type == .voIP else { completion(); return }
        // iOS requires every VoIP push to report a call to CallKit before `completion` runs, or it
        // terminates the app and eventually stops delivering pushes (enforced for all apps built
        // with the iOS 26 SDK). We complete after reporting, in voiceProvider(didReceiveIncoming:).
        pendingPushCompletions.append(completion)
        if !voice.handlePush(payload.dictionaryPayload) {
            // Not a call push we understand. Report and immediately end a placeholder to satisfy iOS.
            let uuid = UUID()
            let update = CXCallUpdate()
            update.remoteHandle = CXHandle(type: .generic, value: "Away")
            provider.reportNewIncomingCall(with: uuid, update: update) { [weak self] _ in
                self?.provider.reportCall(with: uuid, endedAt: Date(), reason: .failed)
                self?.finishPendingPushes()
            }
        }
    }
}

// MARK: - Provider events

extension CallManager: VoiceProviderDelegate {
    func voiceProvider(didReceiveIncoming incoming: CallInfo) {
        var info = incoming
        info.contactName = nameResolver?(info.callerNumber)
        // With several people forwarding to one iPad, a second call can arrive while one is ringing
        // or in progress. The iPad handles one call at a time: the second caller goes to voicemail.
        // iOS still requires us to report it to CallKit before ending it.
        let busy = phase != .idle
        infos[info.id] = info

        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type: .phoneNumber, value: info.callerNumber ?? "Unknown")
        update.localizedCallerName = info.callKitName
        update.supportsDTMF = true
        update.supportsHolding = false
        update.supportsGrouping = false
        update.supportsUngrouping = false
        update.hasVideo = false

        provider.reportNewIncomingCall(with: info.id, update: update) { [weak self] error in
            guard let self else { return }
            if let error {
                // E.g. the iPad is in a Focus mode and the system refused the call.
                NSLog("[Away] CallKit refused incoming call: \(error.localizedDescription)")
                self.voice.reject(info.id)
                self.cleanUp(info.id)
            } else if busy {
                NSLog("[Away] already on a call; sending \(info.callerDisplay) to voicemail")
                self.provider.reportCall(with: info.id, endedAt: Date(), reason: .unanswered)
                self.voice.reject(info.id)
                self.infos.removeValue(forKey: info.id)
                self.onCallEnded?()
            } else {
                self.phase = .ringing(info)
            }
            self.finishPendingPushes()
        }
    }

    func voiceProvider(didCancel callID: UUID) {
        provider.reportCall(with: callID, endedAt: Date(), reason: .remoteEnded)
        cleanUp(callID)
    }

    func voiceProvider(didStartRinging callID: UUID) {
        guard let info = infos[callID], info.isOutgoing else { return }
        provider.reportOutgoingCall(with: callID, startedConnectingAt: Date())
        phase = .dialing(info)
    }

    func voiceProvider(didConnect callID: UUID) {
        guard let info = infos[callID] else { return }
        if info.isOutgoing { provider.reportOutgoingCall(with: callID, connectedAt: Date()) }
        phase = .active(info, since: Date())
        isOnSpeaker = true
        voice.setSpeaker(true)
    }

    func voiceProvider(isReconnecting callID: UUID) {
        guard let info = infos[callID], case let .active(_, since) = phase else { return }
        phase = .reconnecting(info, since: since)
    }

    func voiceProvider(didReconnect callID: UUID) {
        guard let info = infos[callID], case let .reconnecting(_, since) = phase else { return }
        phase = .active(info, since: since)
    }

    func voiceProvider(didEnd callID: UUID, failed: Bool) {
        if !locallyEnded.contains(callID) {
            provider.reportCall(with: callID, endedAt: Date(), reason: failed ? .failed : .remoteEnded)
        }
        cleanUp(callID)
    }
}

// MARK: - CallKit

extension CallManager: CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) {
        voice.audioSessionDidDeactivate()
        for uuid in Array(infos.keys) {
            if voice.hasPendingInvite(uuid) { voice.reject(uuid) } else { voice.hangUp(uuid) }
            cleanUp(uuid)
        }
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        guard voice.hasPendingInvite(action.callUUID), let info = infos[action.callUUID] else {
            action.fail(); return
        }
        voice.answer(action.callUUID)
        phase = .connecting(info)
        // Fulfilling now lets CallKit activate the audio session; the call connects shortly after.
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXStartCallAction) {
        guard let info = infos[action.callUUID], let number = info.callerNumber, let credentialsProvider else {
            action.fail(); return
        }
        Task { @MainActor in
            do {
                // Fresh credentials so a long-idle iPad never dials with an expired token.
                let creds = try await credentialsProvider()
                try switchProviderIfNeeded(to: creds.provider)
                lastCredentials = creds
                voice.connect(to: number, credentials: creds, callID: action.callUUID)
                action.fulfill()
            } catch {
                lastCallError = "Couldn't place the call: \(error.localizedDescription)"
                action.fail()
                cleanUp(action.callUUID)
            }
        }
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        locallyEnded.insert(action.callUUID)
        if voice.hasPendingInvite(action.callUUID) {
            voice.reject(action.callUUID)
            action.fulfill()
            cleanUp(action.callUUID)
        } else if voice.hasCall(action.callUUID) {
            voice.hangUp(action.callUUID) // cleanUp happens in voiceProvider(didEnd:)
            action.fulfill()
        } else {
            action.fulfill()
            cleanUp(action.callUUID)
        }
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        guard voice.hasCall(action.callUUID) else { action.fail(); return }
        voice.setMuted(action.isMuted, action.callUUID)
        isMuted = action.isMuted
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXPlayDTMFCallAction) {
        guard voice.hasCall(action.callUUID) else { action.fail(); return }
        voice.sendDigits(action.digits, action.callUUID)
        action.fulfill()
    }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        voice.audioSessionDidActivate()
    }

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        voice.audioSessionDidDeactivate()
    }
}
