import SwiftUI

/// Full-screen ringing view, readable from across the room.
/// "For Samantha" says whose phone forwarded the call; the caller's number is the hero.
struct IncomingCallView: View {
    @EnvironmentObject private var calls: CallManager

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if let info = calls.phase.info {
                VStack(spacing: 0) {
                    Spacer()
                    Text(info.recipientLine)
                        .font(Theme.title)
                        .foregroundStyle(Theme.answer)
                        .padding(.horizontal, 36).padding(.vertical, 12)
                        .background(Capsule().fill(Theme.answer.opacity(0.15)))
                    Text(info.callerDisplay)
                        .font(.system(size: 96, weight: .bold, design: .rounded))
                        .foregroundStyle(Theme.textPrimary)
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                        .padding(.top, 28)
                    Text("Incoming call")
                        .font(Theme.headline)
                        .foregroundStyle(Theme.textSecondary)
                        .padding(.top, 8)
                    Spacer()
                    HStack(spacing: 220) {
                        CallButton(title: "Decline", systemImage: "phone.down.fill", color: Theme.decline, size: 170) {
                            calls.end()
                        }
                        CallButton(title: "Answer", systemImage: "phone.fill", color: Theme.answer, size: 170) {
                            calls.answer()
                        }
                    }
                    .padding(.bottom, 70)
                }
                .padding(.horizontal, 40)
                .accessibilityElement(children: .contain)
                .accessibilityLabel("Incoming call from \(info.callerDisplay), \(info.recipientLine)")
            }
        }
    }
}
