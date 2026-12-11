import SwiftUI

/// Step-by-step forwarding setup for one person, with a live test.
/// Used in setup and from Settings → person → Forwarding.
struct ForwardingGuideView: View {
    @EnvironmentObject private var model: AppModel
    let member: Member
    @State private var guide: ForwardingGuide?
    @State private var ringDelay = 15
    @State private var test: ForwardingTest?
    @State private var testing = false
    @State private var textResult: String?
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                HStack(spacing: 18) {
                    MemberAvatar(member: member, size: 72)
                    VStack(alignment: .leading) {
                        Text("Forward \(member.name)'s calls").font(Theme.title).foregroundStyle(Theme.textPrimary)
                        Text("\(member.carrierName) · \(PhoneFormat.display(member.cellNumber) ?? member.cellNumber)")
                            .font(Theme.caption).foregroundStyle(Theme.textSecondary)
                    }
                }
                if let error { Text(error).font(Theme.body).foregroundStyle(Theme.decline) }

                if let guide {
                    Text("On \(member.name)'s phone, open the Phone app keypad, dial each code below and press Call. Wait for the confirmation before the next one.")
                        .font(Theme.body).foregroundStyle(Theme.textSecondary)

                    if guide.ringDelay.configurable {
                        HStack {
                            Text("Ring \(member.name)'s phone for").font(Theme.body).foregroundStyle(Theme.textPrimary)
                            Picker("Ring time", selection: $ringDelay) {
                                ForEach([5, 10, 15, 20, 25, 30], id: \.self) { Text("\($0) seconds").tag($0) }
                            }
                            .pickerStyle(.menu).font(Theme.body)
                            Text("before the iPad").font(Theme.body).foregroundStyle(Theme.textPrimary)
                        }
                    }
                    Text(guide.ringDelay.note).font(Theme.caption).foregroundStyle(Theme.textSecondary)

                    section("Turn on", guide.enable, highlight: true)
                    section("Check it worked", guide.check, highlight: false)

                    if guide.confidence != "certain" {
                        Label("\(guide.carrierName) doesn't publish these codes officially. They're the standard ones for its network and usually work; the test below confirms it.", systemImage: "exclamationmark.triangle.fill")
                            .font(Theme.caption).foregroundStyle(Theme.warning)
                    }
                    ForEach(guide.notes, id: \.self) { note in
                        Label(note, systemImage: "info.circle").font(Theme.caption).foregroundStyle(Theme.textSecondary)
                    }

                    testCard

                    DisclosureGroup {
                        section("", guide.disable, highlight: false)
                    } label: {
                        Text("How to turn forwarding off").font(Theme.headline).foregroundStyle(Theme.textSecondary)
                    }
                    .tint(Theme.textSecondary)
                } else if error == nil {
                    ProgressView().controlSize(.large).frame(maxWidth: .infinity)
                }
            }
            .padding(40)
        }
        .task(id: ringDelay) { await loadGuide() }
        .onChange(of: model.lastForwardingEvent?.testId) { _, _ in
            guard let e = model.lastForwardingEvent, e.testId == test?.id else { return }
            Task { await refreshTest() }
        }
    }

    private func section(_ title: String, _ steps: [DialStep], highlight: Bool) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if !title.isEmpty { Text(title).font(Theme.headline).foregroundStyle(Theme.textPrimary) }
            ForEach(Array(steps.enumerated()), id: \.offset) { i, step in
                HStack(spacing: 20) {
                    Text("\(i + 1)").font(Theme.headline).foregroundStyle(.black)
                        .frame(width: 48, height: 48).background(Circle().fill(highlight ? Theme.answer : Color(white: 0.5)))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(step.label).font(Theme.caption).foregroundStyle(Theme.textSecondary)
                        Text(step.dial).font(.system(size: 40, weight: .bold, design: .monospaced))
                            .foregroundStyle(Theme.textPrimary).textSelection(.enabled)
                            .minimumScaleFactor(0.5).lineLimit(1)
                    }
                }
                .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 18).fill(Theme.surface))
            }
        }
    }

    @ViewBuilder private var testCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Test it").font(Theme.headline).foregroundStyle(Theme.textPrimary)
            Text("The house number will call \(member.name)'s phone. **Don't answer it.** After it rings out, the carrier should forward it back here. Takes about a minute.")
                .font(Theme.body).foregroundStyle(Theme.textSecondary)
            HStack(spacing: 16) {
                BigButton(title: testing ? "Testing…" : "Test forwarding", systemImage: "phone.arrow.right", isWorking: testing) {
                    Task { await startTest() }
                }
                BigButton(title: "Send test text", systemImage: "message", color: Theme.surface, foreground: Theme.textPrimary) {
                    Task {
                        do {
                            _ = try await model.api().sendTestText(memberId: member.id)
                            textResult = "Sent a text from the house number to \(member.name). Replying to it should show up in Texts on this iPad."
                        } catch { textResult = error.localizedDescription }
                    }
                }
            }
            if let test, !test.isPending {
                Label(resultText(test), systemImage: test.attributionWorks ? "checkmark.circle.fill" : (test.passed ? "exclamationmark.circle.fill" : "xmark.circle.fill"))
                    .font(Theme.body)
                    .foregroundStyle(test.attributionWorks ? Theme.answer : (test.passed ? Theme.warning : Theme.decline))
            }
            if let textResult { Text(textResult).font(Theme.caption).foregroundStyle(Theme.textSecondary) }
        }
        .padding(22)
        .background(RoundedRectangle(cornerRadius: 22).stroke(Theme.surface, lineWidth: 3))
    }

    private func resultText(_ t: ForwardingTest) -> String {
        if t.attributionWorks { return "Forwarding works, and calls will show “For \(member.name)”." }
        return t.detail ?? (t.passed ? "Forwarding works." : "Forwarding didn't work.")
    }

    private func loadGuide() async {
        do {
            guide = try await model.api().forwardingGuide(memberId: member.id, ringDelay: ringDelay)
            error = nil
        } catch { self.error = error.localizedDescription }
    }

    private func startTest() async {
        testing = true
        test = nil
        do {
            test = try await model.api().startForwardingTest(memberId: member.id)
            // Fallback poll in case the live event is missed: up to ~2 minutes.
            for _ in 0..<40 {
                try await Task.sleep(for: .seconds(3))
                await refreshTest()
                if test?.isPending == false { break }
            }
        } catch is CancellationError {
        } catch { self.error = error.localizedDescription }
        testing = false
    }

    private func refreshTest() async {
        guard let id = test?.id, let t = try? await model.api().forwardingTest(id) else { return }
        test = t
        if !t.isPending { testing = false }
    }
}
