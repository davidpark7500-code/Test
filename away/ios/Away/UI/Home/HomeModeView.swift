import SwiftUI

/// The glanceable kitchen screen: time, who's home, and what's waiting.
struct HomeModeView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager
    @State private var showQuietMenu = false

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            HStack(alignment: .top) {
                TimelineView(.everyMinute) { ctx in
                    VStack(alignment: .leading, spacing: 0) {
                        Text(ctx.date, format: .dateTime.hour().minute())
                            .font(.system(size: 150, weight: .semibold, design: .rounded)).monospacedDigit()
                            .foregroundStyle(Theme.textPrimary)
                        Text(ctx.date, format: .dateTime.weekday(.wide).month(.wide).day())
                            .font(Theme.title).foregroundStyle(Theme.textSecondary)
                    }
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 16) {
                    quietBadge
                    RegistrationBadge(state: calls.registration) { calls.registerForCalls() }
                    if let number = model.household?.sharedNumber {
                        Text("House number  \(PhoneFormat.display(number) ?? number)")
                            .font(Theme.headline).foregroundStyle(Theme.textSecondary)
                    }
                }
            }

            if let members = model.household?.members, !members.isEmpty {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Who's home").font(Theme.headline).foregroundStyle(Theme.textSecondary)
                    HStack(spacing: 28) {
                        ForEach(members) { m in
                            Button { Task { await model.toggleHome(m) } } label: {
                                VStack(spacing: 8) {
                                    MemberAvatar(member: m, size: 104, dimmed: !m.isHome)
                                        .overlay(alignment: .bottomTrailing) {
                                            Circle().fill(m.isHome ? Theme.answer : Color(white: 0.4))
                                                .frame(width: 26, height: 26)
                                                .overlay(Circle().stroke(Theme.background, lineWidth: 4))
                                        }
                                    Text(m.name).font(Theme.headline).foregroundStyle(m.isHome ? Theme.textPrimary : Theme.textSecondary)
                                    Text(m.isHome ? "Home" : "Away").font(Theme.caption).foregroundStyle(Theme.textSecondary)
                                }
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(m.name), \(m.isHome ? "home" : "away"). Tap to change.")
                        }
                    }
                }
            }

            HStack(spacing: 24) {
                CountTile(title: "Missed calls", count: model.summary.missedCalls, systemImage: "phone.arrow.down.left.fill", highlight: Theme.decline) {
                    model.selectedTab = .calls
                }
                CountTile(title: "Unread texts", count: model.summary.unreadTexts, systemImage: "message.fill", highlight: Theme.answer) {
                    model.selectedTab = .messages
                }
                CountTile(title: "New voicemail", count: model.summary.newVoicemails, systemImage: "recordingtape", highlight: Theme.warning) {
                    model.selectedTab = .voicemail
                }
            }
            Spacer(minLength: 0)
        }
        .padding(48)
    }

    @ViewBuilder private var quietBadge: some View {
        let quiet = model.household?.quietNow ?? false
        Button { showQuietMenu = true } label: {
            Label(quiet ? "Quiet hours on" : "Ringing on", systemImage: quiet ? "moon.fill" : "bell.fill")
                .font(Theme.headline)
                .foregroundStyle(quiet ? .black : Theme.textPrimary)
                .padding(.horizontal, 22).padding(.vertical, 14)
                .background(Capsule().fill(quiet ? Theme.warning : Theme.surface))
        }
        .buttonStyle(.plain)
        .confirmationDialog("Quiet hours", isPresented: $showQuietMenu) {
            Button("Quiet for 1 hour") { Task { await model.setQuiet(until: Date().addingTimeInterval(3600)) } }
            Button("Quiet until 7 AM") { Task { await model.setQuiet(until: nextMorning()) } }
            if model.household?.dnd.quietUntil != nil {
                Button("Ring again now") { Task { await model.setQuiet(until: nil) } }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("While quiet, calls go to voicemail without ringing, except favorites and anyone who calls twice in 3 minutes.")
        }
    }

    private func nextMorning() -> Date {
        let cal = Calendar.current
        let today7 = cal.date(bySettingHour: 7, minute: 0, second: 0, of: Date())!
        return today7 > Date() ? today7 : cal.date(byAdding: .day, value: 1, to: today7)!
    }
}

struct RegistrationBadge: View {
    let state: CallManager.Registration
    let retry: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Circle().fill(color).frame(width: 18, height: 18)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                if let detail { Text(detail).font(Theme.caption).foregroundStyle(Theme.textSecondary).lineLimit(3) }
            }
            if case .failed = state {
                Button("Retry", action: retry).font(Theme.headline).buttonStyle(.bordered)
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 12)
        .background(RoundedRectangle(cornerRadius: 18).fill(Theme.surface))
        .accessibilityElement(children: .combine)
    }

    private var color: Color {
        switch state {
        case .registered: return Theme.answer
        case .failed: return Theme.decline
        default: return Theme.warning
        }
    }

    private var title: String {
        switch state {
        case .registered: return "Ready for calls"
        case .failed: return "Can't receive calls"
        case .registering: return "Connecting…"
        case .waitingForPushToken: return "Waiting for Apple push…"
        case .notStarted: return "Not connected"
        }
    }

    private var detail: String? {
        switch state {
        case let .failed(message): return message
        case .waitingForPushToken: return "If this never finishes, check push notifications for this app ID."
        default: return nil
        }
    }
}
