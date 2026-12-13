import Foundation

/// A cloud telephony provider's mobile voice SDK, reduced to what Away needs.
///
/// `CallManager` owns PushKit, CallKit and the UI state and never imports a provider SDK.
/// Each provider (Twilio today; Telnyx, Plivo, Vonage... later) implements this protocol
/// in its own file and is chosen by `makeVoiceProvider(named:)`.
///
/// Threading: called on the main thread; must call its delegate on the main thread.
protocol VoiceProvider: AnyObject {
    /// Matches `provider` in the server's /api/token and /api/household responses.
    static var name: String { get }

    var delegate: VoiceProviderDelegate? { get set }

    /// Registers this iPad to receive calls via VoIP push.
    func register(credentials: VoiceCredentials, pushToken: Data) async throws
    func unregister(credentials: VoiceCredentials, pushToken: Data)

    /// Hands a VoIP push payload to the SDK. Returns false if the push isn't this provider's.
    /// When true, the provider reports `incomingCall` (or `callCancelled`) to its delegate.
    func handlePush(_ payload: [AnyHashable: Any]) -> Bool

    /// Places an outgoing call from the house number. Reports didConnect / didEnd like incoming calls.
    func connect(to number: String, credentials: VoiceCredentials, callID: UUID)

    func answer(_ callID: UUID)
    /// Declines a ringing call. The server then sends the caller to voicemail.
    func reject(_ callID: UUID)
    func hangUp(_ callID: UUID)
    func setMuted(_ muted: Bool, _ callID: UUID)
    func sendDigits(_ digits: String, _ callID: UUID)
    /// True if the provider still knows a ringing (unanswered) invite with this ID.
    func hasPendingInvite(_ callID: UUID) -> Bool
    /// True if the provider has an answered, connecting or outgoing call with this ID.
    func hasCall(_ callID: UUID) -> Bool

    /// CallKit activated/deactivated the audio session; start/stop the SDK's audio.
    func audioSessionDidActivate()
    func audioSessionDidDeactivate()
    func setSpeaker(_ on: Bool)
}

protocol VoiceProviderDelegate: AnyObject {
    func voiceProvider(didReceiveIncoming call: CallInfo)
    /// The caller hung up or the ring timeout passed before anyone answered.
    func voiceProvider(didCancel callID: UUID)
    /// An outgoing call started ringing the other end.
    func voiceProvider(didStartRinging callID: UUID)
    func voiceProvider(didConnect callID: UUID)
    func voiceProvider(isReconnecting callID: UUID)
    func voiceProvider(didReconnect callID: UUID)
    /// The call ended. `failed` is true if it dropped or never connected.
    func voiceProvider(didEnd callID: UUID, failed: Bool)
}

enum VoiceProviderError: LocalizedError {
    case unsupported(String)
    var errorDescription: String? {
        switch self {
        case let .unsupported(name): return "The server uses \"\(name)\" for calls, but this build of the app doesn't support it yet."
        }
    }
}

/// Picks the SDK adapter for the provider the server reports.
func makeVoiceProvider(named name: String) -> VoiceProvider? {
    switch name {
    case TwilioVoiceProvider.name: return TwilioVoiceProvider()
    default: return nil
    }
}
