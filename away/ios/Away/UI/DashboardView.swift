import SwiftUI

/// Milestone 2 main screen: clock, "ready for calls" status, house number, and the shared call log.
/// The full Home Mode (who's home, unread texts, DND) arrives in milestone 6.
struct DashboardView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager
    @State private var showSettings = false

    var body: some View {
        HStack(alignment: .top, spacing: 40) {
            VStack(alignment: .leading, spacing: 24) {
                TimelineView(.everyMinute) { ctx in
                    VStack(alignment: .leading, spacing: 0) {
                        Text(ctx.date, format: .dateTime.hour().minute())
                            .font(Theme.clock)
                            .foregroundStyle(Theme.textPrimary)
                        Text(ctx.date, format: .dateTime.weekday(.wide).month(.wide).day())
                            .font(Theme.headline)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }
                if let number = model.household?.sharedNumber {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("House number").font(Theme.caption).foregroundStyle(Theme.textSecondary)
                        Text(PhoneFormat.display(number) ?? number).font(Theme.title).foregroundStyle(Theme.textPrimary)
                    }
                }
                RegistrationBadge(state: calls.registration) { calls.registerWithTwilio() }
                if let error = model.lastError {
                    Text(error).font(Theme.caption).foregroundStyle(Theme.warning)
                }
                Spacer()
                Button { showSettings = true } label: {
                    Label("Settings", systemImage: "gearshape.fill")
                        .font(Theme.headline)
                        .foregroundStyle(Theme.textSecondary)
                }
                .buttonStyle(.plain)
            }
            .frame(width: 460, alignment: .leading)

            CallLogView()
        }
        .padding(48)
        .sheet(isPresented: $showSettings) { SettingsView() }
    }
}

struct RegistrationBadge: View {
    let state: CallManager.Registration
    let retry: () -> Void

    var body: some View {
        HStack(spacing: 14) {
            Circle().fill(color).frame(width: 22, height: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                if let detail { Text(detail).font(Theme.caption).foregroundStyle(Theme.textSecondary).lineLimit(3) }
            }
            if case .failed = state {
                Button("Retry", action: retry).font(Theme.headline).buttonStyle(.bordered)
            }
        }
        .padding(20)
        .background(RoundedRectangle(cornerRadius: 20).fill(Theme.surface))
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
        case let .registered(at): return "Checked \(at.formatted(date: .omitted, time: .shortened))"
        case let .failed(message): return message
        case .waitingForPushToken: return "If this never finishes, check push notifications are enabled for this app ID."
        default: return nil
        }
    }
}

struct CallLogView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Recent calls").font(Theme.title).foregroundStyle(Theme.textPrimary)
                if model.missedCount > 0 {
                    Text("\(model.missedCount) missed")
                        .font(Theme.caption).foregroundStyle(.black)
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .background(Capsule().fill(Theme.decline))
                }
                Spacer()
                Button { Task { await model.refresh() } } label: {
                    Image(systemName: "arrow.clockwise").font(Theme.headline)
                }
                .accessibilityLabel("Refresh")
            }
            if model.calls.isEmpty {
                Text("No calls yet. Call the house number to test.")
                    .font(Theme.body).foregroundStyle(Theme.textSecondary)
                    .padding(.top, 20)
                Spacer()
            } else {
                ScrollView {
                    LazyVStack(spacing: 10) {
                        ForEach(model.calls) { CallRow(call: $0) }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct CallRow: View {
    let call: CallLogEntry

    var body: some View {
        HStack(spacing: 20) {
            Image(systemName: icon)
                .font(.system(size: 30, weight: .semibold))
                .foregroundStyle(call.isMissed ? Theme.decline : Theme.textSecondary)
                .frame(width: 44)
            VStack(alignment: .leading, spacing: 4) {
                Text(PhoneFormat.display(call.direction == "inbound" ? call.from : call.to) ?? "Unknown")
                    .font(Theme.headline)
                    .foregroundStyle(call.isMissed ? Theme.decline : Theme.textPrimary)
                Text(subtitle).font(Theme.caption).foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Text(call.startedAt, format: .relative(presentation: .named))
                .font(Theme.caption).foregroundStyle(Theme.textSecondary)
        }
        .padding(18)
        .background(RoundedRectangle(cornerRadius: 18).fill(Theme.surface))
    }

    private var icon: String {
        switch call.status {
        case .voicemail: return "recordingtape"
        case .missed, .declined: return "phone.arrow.down.left.fill"
        default: return call.direction == "inbound" ? "phone.arrow.down.left" : "phone.arrow.up.right"
        }
    }

    private var subtitle: String {
        var parts: [String] = []
        if let name = call.memberName { parts.append("for \(name)") }
        else if call.attribution == "direct" { parts.append("house number") }
        switch call.status {
        case .voicemail: parts.append("voicemail")
        case .missed: parts.append("missed")
        case .declined: parts.append("declined")
        case .completed:
            if let d = call.durationSeconds { parts.append(String(format: "%d:%02d", d / 60, d % 60)) }
        default: break
        }
        return parts.joined(separator: " · ")
    }
}

struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Server") {
                    LabeledContent("Address", value: model.serverURL?.absoluteString ?? "-")
                }
                Section {
                    if let members = model.household?.members, !members.isEmpty {
                        ForEach(members) { m in
                            LabeledContent(m.name, value: (PhoneFormat.display(m.cellNumber) ?? m.cellNumber) + (m.ringsIpad ? "" : " (doesn't ring)"))
                        }
                    } else {
                        Text("No members yet. Add them with  npm run member -- add \"Name\" +1555…  (in-app setup comes in milestone 5).")
                    }
                } header: { Text("Household members") } footer: {
                    Text("Calls forwarded from these cell numbers show whose phone they were for.")
                }
                Section {
                    Button("Unpair this iPad", role: .destructive) {
                        model.unpair()
                        dismiss()
                    }
                }
            }
            .navigationTitle("Settings")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
