import SwiftUI
import UIKit

/// Keeps the kitchen iPad awake while Away is open, and dims it at night.
///
/// - While Away is in front, the screen never auto-locks (`isIdleTimerDisabled`). If Away leaves the
///   front (Home button, another app, a restart), iPadOS's own Auto-Lock applies again; calls still
///   ring through CallKit, and texts/voicemail arrive as notifications if the server has Apple push keys.
/// - During quiet hours, after a few minutes without a touch, it shows a dim clock and lowers the
///   brightness. Any touch or incoming call brings it back. The clock drifts a few points every minute
///   so nothing sits in one place all night.
@MainActor
final class NightMode: ObservableObject {
    @Published private(set) var isDimmed = false
    @Published var dimAtNight: Bool { didSet { UserDefaults.standard.set(dimAtNight, forKey: "dimAtNight"); evaluate() } }
    @Published var nightBrightness: Double { didSet { UserDefaults.standard.set(nightBrightness, forKey: "nightBrightness"); if isDimmed { apply() } } }
    var idleMinutes: Double = 5

    private var lastTouch = Date()
    private var savedBrightness: CGFloat?
    private var timer: Timer?
    private var quietNow: () -> Bool = { false }
    private var callActive: () -> Bool = { false }

    init() {
        dimAtNight = UserDefaults.standard.object(forKey: "dimAtNight") as? Bool ?? true
        nightBrightness = UserDefaults.standard.object(forKey: "nightBrightness") as? Double ?? 0.08
    }

    func start(quietNow: @escaping () -> Bool, callActive: @escaping () -> Bool) {
        self.quietNow = quietNow
        self.callActive = callActive
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.evaluate() }
        }
    }

    func touched() {
        lastTouch = Date()
        if isDimmed { wake() }
    }

    func wake() {
        guard isDimmed else { return }
        isDimmed = false
        if let savedBrightness { screen?.brightness = savedBrightness }
        savedBrightness = nil
    }

    /// The app is in front: never auto-lock. In the background iPadOS decides.
    func sceneBecameActive(_ active: Bool) {
        UIApplication.shared.isIdleTimerDisabled = active
        if !active { wake() }
    }

    private func evaluate() {
        if callActive() || !dimAtNight || !quietNow() { wake(); return }
        if !isDimmed, Date().timeIntervalSince(lastTouch) > idleMinutes * 60 {
            isDimmed = true
            apply()
        }
    }

    private func apply() {
        guard let screen else { return }
        if savedBrightness == nil { savedBrightness = screen.brightness }
        screen.brightness = nightBrightness
    }

    private var screen: UIScreen? {
        UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen }.first
    }
}

/// The dim night clock. Red-shifted and low contrast so it doesn't light up a dark kitchen.
struct NightClockView: View {
    @EnvironmentObject private var model: AppModel
    @State private var offset = CGSize.zero

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            TimelineView(.everyMinute) { ctx in
                VStack(spacing: 8) {
                    Text(ctx.date, format: .dateTime.hour().minute())
                        .font(.system(size: 160, weight: .medium, design: .rounded)).monospacedDigit()
                    if model.summary.missedCalls + model.summary.unreadTexts + model.summary.newVoicemails > 0 {
                        Text(waiting).font(.system(size: 30, weight: .semibold, design: .rounded))
                    }
                }
                .foregroundStyle(Color(red: 0.55, green: 0.22, blue: 0.16))
                .offset(offset)
                .onChange(of: ctx.date) { _, _ in
                    offset = CGSize(width: .random(in: -40...40), height: .random(in: -30...30))
                }
            }
        }
        .accessibilityLabel("Night clock. Tap to wake.")
    }

    private var waiting: String {
        var parts: [String] = []
        if model.summary.missedCalls > 0 { parts.append("\(model.summary.missedCalls) missed") }
        if model.summary.unreadTexts > 0 { parts.append("\(model.summary.unreadTexts) texts") }
        if model.summary.newVoicemails > 0 { parts.append("\(model.summary.newVoicemails) voicemail") }
        return parts.joined(separator: " · ")
    }
}
