import AVFoundation
import Foundation

/// Speaks "New text from Mom" when a text arrives, so people across the room know without looking.
/// By default only the sender's name is spoken, never the message content (privacy).
@MainActor
final class Announcer: ObservableObject {
    @Published var announceTexts: Bool { didSet { defaults.set(announceTexts, forKey: "announceTexts") } }
    @Published var speakContent: Bool { didSet { defaults.set(speakContent, forKey: "speakContent") } }
    @Published var announceDuringQuietHours: Bool { didSet { defaults.set(announceDuringQuietHours, forKey: "announceDuringQuietHours") } }

    private let synthesizer = AVSpeechSynthesizer()
    private let defaults = UserDefaults.standard

    init() {
        announceTexts = defaults.object(forKey: "announceTexts") as? Bool ?? true
        speakContent = defaults.object(forKey: "speakContent") as? Bool ?? false
        announceDuringQuietHours = defaults.object(forKey: "announceDuringQuietHours") as? Bool ?? false
    }

    func announceText(from sender: String, body: String?, quietNow: Bool, onCall: Bool) {
        guard announceTexts, !onCall, !quietNow || announceDuringQuietHours else { return }
        var text = "New text from \(sender)."
        if speakContent, let body, !body.isEmpty { text += " \(body.prefix(200))" }
        let utterance = AVSpeechUtterance(string: text)
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.95
        synthesizer.speak(utterance)
    }

    func test() {
        synthesizer.speak(AVSpeechUtterance(string: speakContent ? "New text from Mom. Dinner is at seven." : "New text from Mom."))
    }
}
