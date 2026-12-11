import AVFoundation
import Foundation
import TwilioVoice

/// Twilio Voice iOS SDK (6.x) behind the `VoiceProvider` protocol.
/// This is the only file in the app that imports TwilioVoice.
final class TwilioVoiceProvider: NSObject, VoiceProvider {
    static let name = "twilio"

    weak var delegate: VoiceProviderDelegate?

    private let audioDevice = DefaultAudioDevice()
    private var invites: [UUID: CallInvite] = [:]
    private var calls: [UUID: Call] = [:]

    override init() {
        super.init()
        // Twilio audio stays off until CallKit hands us an active audio session.
        audioDevice.isEnabled = false
        TwilioVoiceSDK.audioDevice = audioDevice
    }

    func register(credentials: VoiceCredentials, pushToken: Data) async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            TwilioVoiceSDK.register(accessToken: credentials.token, deviceToken: pushToken) { error in
                if let error { cont.resume(throwing: error) } else { cont.resume() }
            }
        }
    }

    func unregister(credentials: VoiceCredentials, pushToken: Data) {
        TwilioVoiceSDK.unregister(accessToken: credentials.token, deviceToken: pushToken) { _ in }
    }

    func handlePush(_ payload: [AnyHashable: Any]) -> Bool {
        TwilioVoiceSDK.handleNotification(payload, delegate: self, delegateQueue: nil)
    }

    func connect(to number: String, credentials: VoiceCredentials, callID: UUID) {
        // The server's /webhooks/voice/outbound reads "To" and dials it with the house caller ID.
        let options = ConnectOptions(accessToken: credentials.token) { builder in
            builder.params = ["To": number]
            builder.uuid = callID
        }
        calls[callID] = TwilioVoiceSDK.connect(options: options, delegate: self)
    }

    func answer(_ callID: UUID) {
        guard let invite = invites.removeValue(forKey: callID) else { return }
        let options = AcceptOptions(callInvite: invite) { builder in
            builder.uuid = invite.uuid
        }
        calls[callID] = invite.accept(options: options, delegate: self)
    }

    func reject(_ callID: UUID) {
        // Twilio reports "busy" to the server, which plays voicemail to the caller.
        invites.removeValue(forKey: callID)?.reject()
    }

    func hangUp(_ callID: UUID) { calls[callID]?.disconnect() }
    func setMuted(_ muted: Bool, _ callID: UUID) { calls[callID]?.isMuted = muted }
    func sendDigits(_ digits: String, _ callID: UUID) { calls[callID]?.sendDigits(digits) }
    func hasPendingInvite(_ callID: UUID) -> Bool { invites[callID] != nil }
    func hasCall(_ callID: UUID) -> Bool { calls[callID] != nil }

    func audioSessionDidActivate() { audioDevice.isEnabled = true }
    func audioSessionDidDeactivate() { audioDevice.isEnabled = false }

    /// iPads have no earpiece, so audio already plays on the loudspeaker; this keeps it explicit
    /// and lets the household switch to a connected headset/AirPods.
    func setSpeaker(_ on: Bool) {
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
}

extension TwilioVoiceProvider: NotificationDelegate {
    func callInviteReceived(callInvite: CallInvite) {
        invites[callInvite.uuid] = callInvite
        let info = CallInfo.incoming(id: callInvite.uuid, from: callInvite.from, parameters: callInvite.customParameters ?? [:])
        delegate?.voiceProvider(didReceiveIncoming: info)
    }

    func cancelledCallInviteReceived(cancelledCallInvite: CancelledCallInvite, error: Error) {
        guard let uuid = invites.first(where: { $0.value.callSid == cancelledCallInvite.callSid })?.key else { return }
        invites.removeValue(forKey: uuid)
        delegate?.voiceProvider(didCancel: uuid)
    }
}

extension TwilioVoiceProvider: CallDelegate {
    func callDidStartRinging(call: Call) {
        guard let uuid = call.uuid else { return }
        delegate?.voiceProvider(didStartRinging: uuid)
    }

    func callDidConnect(call: Call) {
        guard let uuid = call.uuid else { return }
        delegate?.voiceProvider(didConnect: uuid)
    }

    func call(call: Call, isReconnectingWithError error: Error) {
        guard let uuid = call.uuid else { return }
        delegate?.voiceProvider(isReconnecting: uuid)
    }

    func callDidReconnect(call: Call) {
        guard let uuid = call.uuid else { return }
        delegate?.voiceProvider(didReconnect: uuid)
    }

    func call(call: Call, didFailToConnectWithError error: Error) {
        NSLog("[Away] call failed to connect: \(error.localizedDescription)")
        guard let uuid = call.uuid else { return }
        calls.removeValue(forKey: uuid)
        delegate?.voiceProvider(didEnd: uuid, failed: true)
    }

    func call(call: Call, didDisconnectWithError error: Error?) {
        guard let uuid = call.uuid else { return }
        calls.removeValue(forKey: uuid)
        delegate?.voiceProvider(didEnd: uuid, failed: error != nil)
    }
}
