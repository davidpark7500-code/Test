import SwiftUI

struct ActiveCallView: View {
    @EnvironmentObject private var calls: CallManager

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if let info = calls.phase.info {
                VStack(spacing: 0) {
                    Spacer()
                    Text(info.recipientLine)
                        .font(Theme.headline)
                        .foregroundStyle(Theme.textSecondary)
                    Text(info.callerDisplay)
                        .font(.system(size: 84, weight: .bold, design: .rounded))
                        .foregroundStyle(Theme.textPrimary)
                        .minimumScaleFactor(0.5).lineLimit(1)
                        .padding(.top, 10)
                    statusLine
                        .font(Theme.title)
                        .padding(.top, 16)
                    Spacer()
                    HStack(spacing: 120) {
                        CallButton(title: calls.isMuted ? "Unmute" : "Mute",
                                   systemImage: calls.isMuted ? "mic.slash.fill" : "mic.fill",
                                   color: calls.isMuted ? Theme.warning : Theme.surface,
                                   size: 130, isOn: calls.isMuted) { calls.toggleMute() }
                        CallButton(title: "End", systemImage: "phone.down.fill", color: Theme.decline, size: 170) {
                            calls.end()
                        }
                        CallButton(title: "Speaker",
                                   systemImage: calls.isOnSpeaker ? "speaker.wave.3.fill" : "speaker.fill",
                                   color: calls.isOnSpeaker ? Theme.answer : Theme.surface,
                                   size: 130, isOn: calls.isOnSpeaker) { calls.toggleSpeaker() }
                    }
                    .padding(.bottom, 70)
                }
                .padding(.horizontal, 40)
            }
        }
    }

    @ViewBuilder private var statusLine: some View {
        switch calls.phase {
        case .connecting:
            Text("Connecting…").foregroundStyle(Theme.textSecondary)
        case let .reconnecting(_, since):
            Text("Reconnecting… \(elapsed(since, Date()))").foregroundStyle(Theme.warning)
        case let .active(_, since):
            TimelineView(.periodic(from: since, by: 1)) { ctx in
                Text(elapsed(since, ctx.date)).foregroundStyle(Theme.answer).monospacedDigit()
            }
        default:
            EmptyView()
        }
    }

    private func elapsed(_ from: Date, _ to: Date) -> String {
        let s = max(0, Int(to.timeIntervalSince(from)))
        return String(format: "%d:%02d", s / 60, s % 60)
    }
}
