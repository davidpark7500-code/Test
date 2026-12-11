import AVFoundation
import Foundation
import UIKit

/// App-wide state: pairing, household info, call log, and the call manager.
@MainActor
final class AppModel: ObservableObject {
    @Published private(set) var serverURL: URL?
    @Published private(set) var isPaired = false
    @Published private(set) var household: Household?
    @Published private(set) var calls: [CallLogEntry] = []
    @Published var lastError: String?

    let callManager = CallManager()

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
        callManager.onCallEnded = { [weak self] in
            Task { @MainActor in
                // Give the server a moment to receive the provider's final status callback.
                try? await Task.sleep(for: .seconds(2))
                await self?.refresh()
            }
        }
    }

    /// Called at launch from the app delegate, so PushKit is ready even when iOS
    /// launches the app in the background for an incoming call.
    func bootstrap() {
        guard isPaired else { return }
        callManager.start()
        Task { await refresh() }
    }

    func api() -> APIClient {
        APIClient(baseURL: serverURL ?? URL(string: "https://invalid.local")!, deviceToken: Keychain.get(Self.deviceTokenKey))
    }

    func pair(serverAddress: String, code: String) async {
        lastError = nil
        var address = serverAddress.trimmingCharacters(in: .whitespacesAndNewlines)
        while address.hasSuffix("/") { address.removeLast() }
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
            await refresh()
        } catch {
            lastError = error.localizedDescription
        }
    }

    func unpair() {
        callManager.stop()
        Keychain.set(nil, for: Self.deviceTokenKey)
        isPaired = false
        household = nil
        calls = []
    }

    func refresh() async {
        guard isPaired else { return }
        do {
            async let h = api().household()
            async let c = api().calls()
            household = try await h
            calls = try await c
            lastError = nil
        } catch let APIError.server(status, _) where status == 401 {
            lastError = APIError.server(status: 401, message: "").errorDescription
        } catch {
            lastError = "Can't reach the Away server: \(error.localizedDescription)"
        }
    }

    var missedCount: Int { calls.filter(\.isMissed).count }
}
