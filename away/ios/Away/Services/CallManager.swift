import AVFoundation
import CallKit
import Foundation
import PushKit
import TwilioVoice

/// Owns everything about calls on this iPad:
///  - PushKit VoIP registration (so Twilio can wake the app when a call arrives)
///  - Twilio Voice registration with a short-lived access token from our server
///  - CallKit, so incoming calls behave like real phone calls (system banner, lock screen, audio session)
///
/// All delegate callbacks are delivered on the main queue.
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
        case ringing(IncomingCallInfo)
        case connecting(IncomingCallInfo)
        case active(IncomingCallInfo, since: Date)
        case reconnecting(IncomingCallInfo, since: Date)

        var info: IncomingCallInfo? {
            switch self {
            case .idle: return nil
            case let .ringing(i), let .connecting(i): return i
            case let .active(i, _), let .reconnecting(i, _): return i
            }
        }
    }

    @Published private(set) var registration: Registration = .notStarted
    @Published private(set) var phase: Phase = .idle
    @Published private(set) var isMuted = false
    @Published private(set) var isOnSpeaker = true

    /// Fetches a fresh Twilio access token from our server.
    var tokenProvider: (() async throws -> String)?
    /// Called when a call ends or a ringing call is cancelled, e.g. to refresh the call log.
    var onCallEnded: (() -> Void)?

    private let provider: CXProvider
    private let callController = CXCallController()
    private let audioDevice = DefaultAudioDevice()
    private var pushRegistry: PKPushRegistry?
    private var voipToken: Data?
    private var lastAccessToken: String?

    private var invites: [UUID: CallInvite] = [:]
    private var calls: [UUID: Call] = [:]
    private var infos: [UUID: IncomingCallInfo] = [:]
    private var locallyEnded: Set<UUID> = []
    private var pendingPushCompletions: [() -> Void] = []
    private var refreshTimer: Timer?

    override init() {
        let config = CXProviderConfiguration()
        config.maximumCallGroups = 1
        config.maximumCallsPerCallGroup = 1
        config.supportsVideo = false
        config.supportedHandleTypes = [.phoneNumber, .generic]
        config.includesCallsInRecents = true
        provider = CXProvider(configuration: config)
        super.init()
        provider.setDelegate(self, queue: nil)
        // Twilio audio stays off until CallKit hands us an active audio session.
        audioDevice.isEnabled = false
        TwilioVoiceSDK.audioDevice = audioDevice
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
        // Access tokens last 12h and Twilio drops idle registrations; re-register regularly.
        refreshTimer?.invalidate()
        refreshTimer = Timer.scheduledTimer(withTimeInterval: 4 * 60 * 60, repeats: true) { [weak self] _ in
            self?.registerWithTwilio()
        }
        registerWithTwilio()
    }

    /// Stops ringing on this iPad (used when unpairing).
    func stop() {
        refreshTimer?.invalidate()
        if let token = lastAccessToken, let voipToken {
            TwilioVoiceSDK.unregister(accessToken: token, deviceToken: voipToken) { _ in }
        }
        registration = .notStarted
    }

    func registerWithTwilio() {
        guard let voipToken else {
            if pushRegistry != nil { registration = .waitingForPushToken }
            return
        }
        guard let tokenProvider else { return }
        registration = .registering
        Task { @MainActor in
            do {
                let token = try await tokenProvider()
                lastAccessToken = token
                TwilioVoiceSDK.register(accessToken: token, deviceToken: voipToken) { [weak self] error in
                    DispatchQueue.main.async {
                        if let error {
                            self?.registration = .failed("Twilio registration failed: \(error.localizedDescription)")
                        } else {
                            self?.registration = .registered(at: Date())
                        }
                    }
                }
            } catch {
                registration = .failed(error.localizedDescription)
            }
        }
    }

    // MARK: - Actions from the in-app UI (all routed through CallKit so the system stays in sync)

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

    func toggleSpeaker() {
        setSpeaker(!isOnSpeaker)
    }

    private func request(_ action: CXAction) {
        callController.request(CXTransaction(action: action)) { error in
            if let error { NSLog("[Away] CallKit request failed: \(error.localizedDescription)") }
        }
    }

    /// iPads have no earpiece, so audio already plays on the loudspeaker; this keeps it explicit
    /// and lets the household switch to a connected headset/AirPods.
    private func setSpeaker(_ on: Bool) {
        isOnSpeaker = on
        audioDevice.block = {
            DefaultAudioDevice.DefaultAVAudioSessionConfigurationBlock()
            do {
                try AVAudioSession.sharedInstance().overrideOutputAudioPort(on ? .speaker : .none)
            } catch {
                NSLog("[Away] audio route change failed: \(error.localizedDescription)")
            }
        }
        audioDevice.block()
    }

    private func finishPendingPushes() {
        let completions = pendingPushCompletions
        pendingPushCompletions.removeAll()
        completions.forEach { $0() }
    }

    private func cleanUp(_ uuid: UUID) {
        invites.removeValue(forKey: uuid)
        calls.removeValue(forKey: uuid)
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
        registerWithTwilio()
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        guard type == .voIP else { return }
        if let token = lastAccessToken, let voipToken {
            TwilioVoiceSDK.unregister(accessToken: token, deviceToken: voipToken) { _ in }
        }
        voipToken = nil
        registration = .waitingForPushToken
    }

    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload,
                      for type: PKPushType, completion: @escaping () -> Void) {
        guard type == .voIP else { completion(); return }
        // iOS requires every VoIP push to report a call to CallKit before `completion` runs,
        // or it stops delivering pushes to the app. We complete after reporting (see callInviteReceived).
        pendingPushCompletions.append(completion)
        let handled = TwilioVoiceSDK.handleNotification(payload.dictionaryPayload, delegate: self, delegateQueue: nil)
        if !handled {
            // Not a Twilio call push. Report and immediately end a placeholder to satisfy iOS.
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

// MARK: - Twilio notifications (incoming invites)

extension CallManager: NotificationDelegate {
    func callInviteReceived(callInvite: CallInvite) {
        let info = IncomingCallInfo(id: callInvite.uuid, callSid: callInvite.callSid,
                                    from: callInvite.from, parameters: callInvite.customParameters ?? [:])
        invites[callInvite.uuid] = callInvite
        infos[callInvite.uuid] = info

        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type: .phoneNumber, value: info.callerNumber ?? "Unknown")
        update.localizedCallerName = info.callKitName
        update.supportsDTMF = true
        update.supportsHolding = false
        update.supportsGrouping = false
        update.supportsUngrouping = false
        update.hasVideo = false

        provider.reportNewIncomingCall(with: callInvite.uuid, update: update) { [weak self] error in
            guard let self else { return }
            if let error {
                // E.g. the iPad is in Do Not Disturb / Focus and the system refused the call.
                NSLog("[Away] CallKit refused incoming call: \(error.localizedDescription)")
                callInvite.reject()
                self.cleanUp(callInvite.uuid)
            } else {
                self.phase = .ringing(info)
            }
            self.finishPendingPushes()
        }
    }

    func cancelledCallInviteReceived(cancelledCallInvite: CancelledCallInvite, error: Error) {
        // Caller hung up, or the ring timeout passed and the server sent them to voicemail.
        guard let uuid = invites.first(where: { $0.value.callSid == cancelledCallInvite.callSid })?.key else { return }
        provider.reportCall(with: uuid, endedAt: Date(), reason: .remoteEnded)
        cleanUp(uuid)
    }
}

// MARK: - Twilio call lifecycle

extension CallManager: CallDelegate {
    func callDidConnect(call: Call) {
        guard let uuid = call.uuid, let info = infos[uuid] else { return }
        phase = .active(info, since: Date())
        setSpeaker(true)
    }

    func call(call: Call, isReconnectingWithError error: Error) {
        guard let uuid = call.uuid, let info = infos[uuid] else { return }
        if case let .active(_, since) = phase { phase = .reconnecting(info, since: since) }
    }

    func callDidReconnect(call: Call) {
        guard let uuid = call.uuid, let info = infos[uuid] else { return }
        if case let .reconnecting(_, since) = phase { phase = .active(info, since: since) }
    }

    func call(call: Call, didFailToConnectWithError error: Error) {
        NSLog("[Away] call failed to connect: \(error.localizedDescription)")
        guard let uuid = call.uuid else { return }
        provider.reportCall(with: uuid, endedAt: Date(), reason: .failed)
        cleanUp(uuid)
    }

    func call(call: Call, didDisconnectWithError error: Error?) {
        guard let uuid = call.uuid else { return }
        if !locallyEnded.contains(uuid) {
            provider.reportCall(with: uuid, endedAt: Date(), reason: error == nil ? .remoteEnded : .failed)
        }
        cleanUp(uuid)
    }
}

// MARK: - CallKit

extension CallManager: CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) {
        audioDevice.isEnabled = false
        invites.values.forEach { $0.reject() }
        calls.values.forEach { $0.disconnect() }
        for uuid in Array(infos.keys) { cleanUp(uuid) }
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        guard let invite = invites.removeValue(forKey: action.callUUID), let info = infos[action.callUUID] else {
            action.fail(); return
        }
        let options = AcceptOptions(callInvite: invite) { builder in
            builder.uuid = invite.uuid
        }
        calls[action.callUUID] = invite.accept(options: options, delegate: self)
        phase = .connecting(info)
        // Fulfilling now lets CallKit activate the audio session; the call connects shortly after.
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        locallyEnded.insert(action.callUUID)
        if let invite = invites[action.callUUID] {
            // Declined while ringing: Twilio reports "busy" and the server plays voicemail to the caller.
            invite.reject()
            action.fulfill()
            cleanUp(action.callUUID)
        } else if let call = calls[action.callUUID] {
            call.disconnect() // cleanUp happens in didDisconnect
            action.fulfill()
        } else {
            action.fulfill()
            cleanUp(action.callUUID)
        }
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        guard let call = calls[action.callUUID] else { action.fail(); return }
        call.isMuted = action.isMuted
        isMuted = action.isMuted
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXPlayDTMFCallAction) {
        guard let call = calls[action.callUUID] else { action.fail(); return }
        call.sendDigits(action.digits)
        action.fulfill()
    }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        audioDevice.isEnabled = true
    }

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        audioDevice.isEnabled = false
    }
}
