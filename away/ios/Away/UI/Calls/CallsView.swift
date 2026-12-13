import SwiftUI

struct CallsView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    @State private var missedOnly = false

    private var shown: [CallLogEntry] { missedOnly ? model.calls.filter(\.isMissed) : model.calls }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack {
                Text("Calls").font(Theme.title).foregroundStyle(Theme.textPrimary)
                Spacer()
                Picker("Show", selection: $missedOnly) {
                    Text("All").tag(false)
                    Text("Missed").tag(true)
                }
                .pickerStyle(.segmented).frame(width: 280)
            }
            if shown.isEmpty {
                Spacer()
                Text(missedOnly ? "No missed calls." : "No calls yet.")
                    .font(Theme.headline).foregroundStyle(Theme.textSecondary).frame(maxWidth: .infinity)
                Spacer()
            } else {
                ScrollView {
                    LazyVStack(spacing: 12) {
                        ForEach(shown) { CallRow(entry: $0) }
                    }
                }
                .refreshable { await model.refreshCalls() }
            }
        }
        .padding(40)
        .task { await model.refreshCalls(); await model.markCallsSeen() }
    }
}

struct CallRow: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    let entry: CallLogEntry

    var body: some View {
        HStack(spacing: 20) {
            Image(systemName: icon).font(.system(size: 30, weight: .semibold))
                .foregroundStyle(entry.isMissed ? Theme.decline : Theme.textSecondary).frame(width: 44)
            VStack(alignment: .leading, spacing: 4) {
                Text(contacts.display(entry.otherNumber))
                    .font(Theme.headline).foregroundStyle(entry.isMissed ? Theme.decline : Theme.textPrimary)
                Text(subtitle).font(Theme.caption).foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Text(entry.startedAt.relative).font(Theme.caption).foregroundStyle(Theme.textSecondary)
            if let number = entry.otherNumber {
                roundButton("message.fill", Theme.surface) { model.text(number) }
                    .accessibilityLabel("Text \(contacts.display(number))")
                roundButton("phone.fill", Theme.answer) { model.call(number) }
                    .accessibilityLabel("Call \(contacts.display(number))")
            }
        }
        .padding(.horizontal, 24).padding(.vertical, 16)
        .background(RoundedRectangle(cornerRadius: 20).fill(Theme.surface.opacity(entry.seen ? 0.6 : 1)))
    }

    private func roundButton(_ icon: String, _ color: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 26, weight: .semibold))
                .foregroundStyle(color == Theme.answer ? .black : Theme.textPrimary)
                .frame(width: 64, height: 64)
                .background(Circle().fill(color == Theme.surface ? Color(white: 0.2) : color))
        }
        .buttonStyle(.plain)
    }

    private var icon: String {
        if !entry.isInbound { return "phone.arrow.up.right" }
        if entry.isMissed { return "phone.arrow.down.left" }
        return "phone.arrow.down.left.fill"
    }

    private var subtitle: String {
        var parts: [String] = []
        if entry.isInbound {
            if let name = entry.memberName { parts.append("For \(name)") }
            else if entry.attribution == "direct" { parts.append("To the house number") }
            else { parts.append("Forwarded") }
        } else {
            parts.append("Outgoing")
        }
        switch entry.status {
        case .answered, .completed:
            if let d = entry.durationSeconds, d > 0 { parts.append(Duration.seconds(d).formatted(.time(pattern: .minuteSecond))) }
        case .voicemail: parts.append("Left voicemail")
        case .missed: parts.append("Missed")
        case .declined: parts.append("Declined")
        case .failed: parts.append("Failed")
        case .ringing: parts.append("Ringing")
        }
        switch entry.note {
        case "dnd": parts.append("Quiet hours")
        case "member-off": parts.append("Ringing off for this person")
        case "busy": parts.append("iPad was on another call")
        default: break
        }
        return parts.joined(separator: " · ")
    }
}
