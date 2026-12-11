import AVFoundation
import Foundation
import UIKit
import UserNotifications

/// App-wide state: pairing, household, call log, texts, voicemail, live updates.
@MainActor
final class AppModel: ObservableObject {
    enum Tab: Hashable { case home, calls, messages, voicemail, keypad, settings }

    @Published private(set) var serverURL: URL?
    @Published private(set) var isPaired = false
    @Published private(set) var household: Household?
    @Published private(set) var summary: Summary = .empty
    @Published private(set) var calls: [CallLogEntry] = []
    @Published private(set) var threads: [ThreadSummary] = []
    @Published private(set) var voicemails: [Voicemail] = []
    @Published private(set) var favorites: [Favorite] = []
    @Published private(set) var isLive = false
    /// Bumped on every message event so open conversations reload.
    @Published private(set) var messagesVersion = 0
    /// Latest forwarding-test result pushed by the server.
    @Published private(set) var lastForwardingEvent: ServerEvent?
    @Published var selectedTab: Tab = .home
    /// Conversation to open when switching to Messages (e.g. "Text back" from the call log).
    @Published var openThread: String?
    @Published var lastError: String?

    let callManager = CallManager()
    let contacts = ContactsStore()
    let announcer = Announcer()
    let glance = GlanceStore()
    let timers = KitchenTimers()
    let calendar = CalendarStore()
    let nightMode = NightMode()
    /// Whether iOS allows Away's lock-screen alerts (texts, voicemail, missed calls, timers).
    @Published private(set) var notificationsAllowed: Bool?
    private var pushToken: String?
    private let eventStream = EventStream()
    private var pollTimer: Timer?

    private static let serverURLKey = "serverURL"
    private static let deviceTokenKey = "deviceToken"

    init() {
        if let s = UserDefaults.standard.string(forKey: Self.serverURLKey), let url = URL(string: s) {
            serverURL = url
        }
        isPaired = serverURL != nil && Keychain.get(Self.deviceTokenKey) != nil
        callManager.credentialsProvider = { [weak self] in
            guard let self else { throw APIError.notPaired }
            return try await self.api().voiceCredentials()
        }
        callManager.nameResolver = { [weak self] number in
            MainActor.assumeIsolated { self?.contacts.name(for: number) }
        }
        callManager.onCallEnded = { [weak self] in
            Task { @MainActor in
                // Give the server a moment to receive the provider's final status callback.
                try? await Task.sleep(for: .seconds(2))
                await self?.refreshCalls()
            }
        }
    }

    /// Called at launch from the app delegate, so PushKit is ready even when iOS
    /// launches the app in the background for an incoming call.
    func bootstrap() {
        nightMode.start(
            quietNow: { [weak self] in MainActor.assumeIsolated { self?.household?.quietNow ?? false } },
            callActive: { [weak self] in MainActor.assumeIsolated { self?.callManager.phase != .idle } }
        )
        guard isPaired else { return }
        callManager.start()
        startLiveUpdates()
        glance.start(api: { [weak self] in self?.api() ?? APIClient(baseURL: URL(string: "https://invalid.local")!, deviceToken: nil) })
        Task {
            await contacts.load()
            await calendar.reload()
            await refreshAll()
            await requestNotifications()
        }
    }

    // MARK: - Lock-screen alerts

    /// Asks once for permission, then registers with Apple push. Alerts for texts, voicemail and
    /// missed calls need this plus the APNS_* settings on the server; timers only need permission.
    func requestNotifications() async {
        let center = UNUserNotificationCenter.current()
        let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        notificationsAllowed = granted
        if granted { UIApplication.shared.registerForRemoteNotifications() }
    }

    func didRegisterPushToken(_ data: Data) {
        let token = data.map { String(format: "%02x", $0) }.joined()
        pushToken = token
        Task { await uploadPushToken() }
    }

    func uploadPushToken() async {
        guard isPaired, let pushToken else { return }
        #if DEBUG
        let environment = "development"
        #else
        let environment = "production"
        #endif
        try? await api().registerPushToken(pushToken, environment: environment)
    }

    func setLocationFromThisIPad() async throws {
        let loc = try await LocationFinder().current()
        try await updateHousehold(HouseholdPatch(location: loc))
        await glance.refresh()
    }

    func api() -> APIClient {
        APIClient(baseURL: serverURL ?? URL(string: "https://invalid.local")!, deviceToken: Keychain.get(Self.deviceTokenKey))
    }

    // MARK: - Pairing

    func pair(serverAddress: String, code: String) async {
        lastError = nil
        var address = serverAddress.trimmingCharacters(in: .whitespacesAndNewlines)
        while address.hasSuffix("/") { address.removeLast() }
        if !address.contains("://") { address = "https://" + address }
        guard let url = URL(string: address), url.scheme == "https" || url.host?.hasSuffix(".local") == true else {
            lastError = APIError.invalidURL.errorDescription
            return
        }
        do {
            let client = APIClient(baseURL: url, deviceToken: nil)
            let result = try await client.pair(code: code, deviceName: UIDevice.current.name)
            Keychain.set(result.deviceToken, for: Self.deviceTokenKey)
            UserDefaults.standard.set(url.absoluteString, forKey: Self.serverURLKey)
            serverURL = url
            isPaired = true
            _ = await AVAudioApplication.requestRecordPermission()
            callManager.start()
            startLiveUpdates()
            glance.start(api: { [weak self] in self?.api() ?? APIClient(baseURL: URL(string: "https://invalid.local")!, deviceToken: nil) })
            await refreshAll()
            await requestNotifications()
            await uploadPushToken()
        } catch {
            lastError = error.localizedDescription
        }
    }

    func unpair() {
        let client = api()
        Task { try? await client.registerPushToken(nil, environment: "development") }
        callManager.stop()
        eventStream.stop()
        pollTimer?.invalidate()
        Keychain.set(nil, for: Self.deviceTokenKey)
        isPaired = false
        household = nil
        calls = []; threads = []; voicemails = []; favorites = []
        summary = .empty
    }

    // MARK: - Live updates

    private func startLiveUpdates() {
        let client = api() // value type: safe to use from the stream's background task
        eventStream.start(
            request: { try client.eventsRequest() },
            onConnect: { [weak self] in
                self?.isLive = true
                Task { await self?.refreshAll() } // catch up on anything missed while disconnected
            },
            onEvent: { [weak self] event in self?.handle(event) }
        )
        // Safety net in case the stream silently stalls.
        pollTimer?.invalidate()
        pollTimer = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.refreshAll() }
        }
    }

    private func handle(_ event: ServerEvent) {
        switch event.type {
        case "call.updated":
            Task { await refreshCalls() }
        case "message.received":
            messagesVersion += 1
            Task {
                await refreshThreads()
                await refreshSummary()
                announce(event)
            }
        case "message.updated":
            messagesVersion += 1
            Task { await refreshThreads() }
        case "voicemail.new":
            Task { await refreshVoicemails(); await refreshCalls() }
        case "forwarding.test":
            lastForwardingEvent = event
        case "household.updated":
            Task { await refreshHousehold(); await refreshSummary() }
        default:
            break
        }
    }

    private func announce(_ event: ServerEvent) {
        guard let from = event.from else { return }
        let body = threads.first { $0.otherNumber == from }?.lastMessage.body
        announcer.announceText(from: contacts.display(from), body: body,
                               quietNow: summary.quietNow, onCall: callManager.phase != .idle)
    }

    // MARK: - Refresh

    func refreshAll() async {
        guard isPaired else { return }
        await refreshHousehold()
        async let a: Void = refreshCalls()
        async let b: Void = refreshThreads()
        async let c: Void = refreshVoicemails()
        async let d: Void = refreshFavorites()
        _ = await (a, b, c, d)
    }

    func refreshHousehold() async {
        await load { household = try await api().household() }
    }

    func refreshSummary() async {
        await load { summary = try await api().summary() }
    }

    func refreshCalls() async {
        await load {
            calls = try await api().calls()
            summary = try await api().summary()
        }
    }

    func refreshThreads() async {
        await load { threads = try await api().threads() }
    }

    func refreshVoicemails() async {
        await load {
            voicemails = try await api().voicemails()
            summary = try await api().summary()
        }
    }

    func refreshFavorites() async {
        await load { favorites = try await api().favorites() }
    }

    private func load(_ work: () async throws -> Void) async {
        guard isPaired else { return }
        do {
            try await work()
            lastError = nil
        } catch let error as APIError where error.isUnauthorized {
            lastError = error.errorDescription
        } catch is CancellationError {
        } catch {
            lastError = "Can't reach the Away server: \(error.localizedDescription)"
        }
    }

    // MARK: - Actions used across screens

    func markCallsSeen() async {
        guard summary.missedCalls > 0 else { return }
        try? await api().markCallsSeen()
        await refreshSummary()
    }

    func updateHousehold(_ patch: HouseholdPatch) async throws {
        household = try await api().updateHousehold(patch)
        await refreshSummary()
    }

    /// Updates local state after a call that returns the household (e.g. buying a number).
    func apply(_ newHousehold: Household) {
        household = newHousehold
    }

    func saveFavorites(_ list: [Favorite]) async throws {
        favorites = try await api().saveFavorites(list)
    }

    func toggleHome(_ member: Member) async {
        await load {
            _ = try await api().updateMember(member.id, MemberPatch(isHome: !member.isHome))
            household = try await api().household()
        }
    }

    /// Quiet hours on right now until `date` (nil turns the manual override off).
    func setQuiet(until date: Date?) async {
        guard var dnd = household?.dnd else { return }
        dnd.quietUntil = date
        do { try await updateHousehold(HouseholdPatch(dnd: dnd)) } catch { lastError = error.localizedDescription }
    }

    func call(_ number: String) {
        Task {
            do {
                let check = try await api().dialCheck(number)
                guard check.ok, let e164 = check.number else {
                    callManager.lastCallError = check.message ?? "That number can't be called."
                    return
                }
                callManager.startCall(to: e164)
            } catch {
                callManager.lastCallError = error.localizedDescription
            }
        }
    }

    func text(_ number: String) {
        openThread = number
        selectedTab = .messages
    }
}
