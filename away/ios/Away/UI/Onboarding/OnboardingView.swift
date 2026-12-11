import SwiftUI

/// First-run setup: household, house number, people, forwarding per person, texts, done.
struct OnboardingView: View {
    @EnvironmentObject private var model: AppModel

    enum Step: Int, CaseIterable {
        case welcome, household, number, people, forwarding, texts, done
        var title: String {
            switch self {
            case .welcome: return "Welcome"
            case .household: return "Household"
            case .number: return "House number"
            case .people: return "People"
            case .forwarding: return "Forwarding"
            case .texts: return "Texts"
            case .done: return "Done"
            }
        }
    }

    @State private var step: Step = .welcome

    var body: some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 18) {
                Text("Set up Away").font(Theme.headline).foregroundStyle(Theme.textPrimary).padding(.bottom, 12)
                ForEach(Step.allCases, id: \.self) { s in
                    HStack(spacing: 14) {
                        Image(systemName: s.rawValue < step.rawValue ? "checkmark.circle.fill" : (s == step ? "circle.inset.filled" : "circle"))
                            .foregroundStyle(s.rawValue <= step.rawValue ? Theme.answer : Theme.textSecondary)
                        Text(s.title).foregroundStyle(s == step ? Theme.textPrimary : Theme.textSecondary)
                    }
                    .font(Theme.body)
                }
                Spacer()
            }
            .padding(36).frame(width: 300).background(Color(white: 0.06))

            VStack(spacing: 0) {
                Group {
                    switch step {
                    case .welcome: WelcomeStep()
                    case .household: HouseholdStep()
                    case .number: NumberStep()
                    case .people: PeopleStep()
                    case .forwarding: ForwardingStep()
                    case .texts: TextsStep()
                    case .done: DoneStep()
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)

                HStack {
                    if step != .welcome {
                        BigButton(title: "Back", systemImage: "chevron.left", color: Theme.surface, foreground: Theme.textPrimary) { move(-1) }
                    }
                    Spacer()
                    if step != .done {
                        BigButton(title: "Next", systemImage: "chevron.right") { move(1) }
                            .disabled(!canAdvance).opacity(canAdvance ? 1 : 0.4)
                    }
                }
                .padding(32)
            }
        }
    }

    private var canAdvance: Bool {
        switch step {
        case .number: return model.household?.sharedNumber != nil
        case .people: return !(model.household?.members.isEmpty ?? true)
        default: return true
        }
    }

    private func move(_ delta: Int) {
        if let next = Step(rawValue: step.rawValue + delta) { withAnimation { step = next } }
    }
}

private struct StepHeader: View {
    let title: String
    let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(title).font(Theme.hero).foregroundStyle(Theme.textPrimary)
            Text(text).font(Theme.body).foregroundStyle(Theme.textSecondary).fixedSize(horizontal: false, vertical: true)
        }
    }
}

private struct WelcomeStep: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                StepHeader(title: "Leave your phones in another room.",
                           text: "Away gives your household one shared house number that rings this iPad. Here's exactly how it works, including what it can't do.")
                point("phone.arrow.right", "Calls to your own cell numbers",
                      "Each person sets their phone to forward calls it doesn't answer (or when it's off) to the house number. Your phone rings first for a few seconds, then this iPad rings.")
                point("message", "Texts", "The house number gets texts and shows them here. **Texts sent to your own cell numbers still only go to your phones.** No app can receive those. Give out the house number to people you want to reach you here.")
                point("phone.arrow.up.right", "Calling out", "Calls and texts from this iPad come from the house number, not your own number.")
                point("recordingtape", "Voicemail", "Calls nobody answers go to the house voicemail, which everyone here can play. Calls are never recorded; only voicemails are, after a spoken notice.")
                point("exclamationmark.triangle", "No 911", "Emergency calls can't be made from this iPad. Keep a phone or landline in reach for that.")
            }
            .padding(48)
        }
    }

    private func point(_ icon: String, _ title: String, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 22) {
            Image(systemName: icon).font(.system(size: 34)).foregroundStyle(Theme.answer).frame(width: 50)
            VStack(alignment: .leading, spacing: 6) {
                Text(title).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                Text(text).font(Theme.body).foregroundStyle(Theme.textSecondary).fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

private struct HouseholdStep: View {
    @EnvironmentObject private var model: AppModel
    @State private var name = ""
    @State private var saved = false
    @State private var locating = false
    @State private var locationError: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 28) {
            StepHeader(title: "Your household", text: "Shown on the Home screen.")
            TextField("e.g. The Parks", text: $name)
                .font(Theme.title).padding(20)
                .background(RoundedRectangle(cornerRadius: 18).fill(Theme.surface))
                .frame(maxWidth: 600)
            Text("Time zone: \(TimeZone.current.identifier) (from this iPad). Quiet hours use it.")
                .font(Theme.body).foregroundStyle(Theme.textSecondary)
            HStack(spacing: 16) {
                BigButton(title: model.household?.location == nil ? "Use this iPad's location for weather" : "Weather: \(model.household?.location?.label ?? "location set")",
                          systemImage: "location.fill", color: Theme.surface, foreground: Theme.textPrimary, isWorking: locating) {
                    Task {
                        locating = true
                        do { try await model.setLocationFromThisIPad(); locationError = nil } catch { locationError = error.localizedDescription }
                        locating = false
                    }
                }
            }
            if let locationError { Text(locationError).font(Theme.caption).foregroundStyle(Theme.warning) }
            BigButton(title: saved ? "Saved" : "Save", systemImage: saved ? "checkmark" : nil) {
                Task {
                    try? await model.updateHousehold(HouseholdPatch(householdName: name, timezone: TimeZone.current.identifier))
                    saved = true
                }
            }
        }
        .padding(48)
        .onAppear { name = model.household?.householdName ?? "" }
    }
}

private struct NumberStep: View {
    @EnvironmentObject private var model: AppModel
    @State private var areaCode = ""
    @State private var results: [AvailableNumber] = []
    @State private var searching = false
    @State private var buying: AvailableNumber?
    @State private var existing = ""
    @State private var error: String?
    @State private var working = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                StepHeader(title: "The house number", text: "One phone number for the whole household. Everyone's phones forward to it, and you can give it out for texts.")
                if let n = model.household?.sharedNumber {
                    Label("House number: \(PhoneFormat.display(n) ?? n)", systemImage: "checkmark.circle.fill")
                        .font(Theme.title).foregroundStyle(Theme.answer)
                    Text("All set. You can go to the next step.").font(Theme.body).foregroundStyle(Theme.textSecondary)
                } else {
                    Text("Get a new number").font(Theme.headline).foregroundStyle(Theme.textPrimary)
                    HStack(spacing: 16) {
                        TextField("Area code", text: $areaCode).keyboardType(.numberPad)
                            .font(Theme.title).padding(16).frame(width: 220)
                            .background(RoundedRectangle(cornerRadius: 16).fill(Theme.surface))
                        BigButton(title: "Search", systemImage: "magnifyingglass", isWorking: searching) { Task { await search() } }
                            .disabled(areaCode.count != 3)
                    }
                    ForEach(results) { n in
                        Button { buying = n } label: {
                            HStack {
                                Text(PhoneFormat.display(n.number) ?? n.number).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                                Text([n.locality, n.region].compactMap { $0 }.joined(separator: ", ")).font(Theme.body).foregroundStyle(Theme.textSecondary)
                                Spacer()
                                Text("Choose").font(Theme.headline).foregroundStyle(Theme.answer)
                            }
                            .padding(18).background(RoundedRectangle(cornerRadius: 16).fill(Theme.surface))
                        }
                        .buttonStyle(.plain)
                    }
                    Divider().overlay(Theme.surface)
                    Text("Or use a number you already bought").font(Theme.headline).foregroundStyle(Theme.textPrimary)
                    HStack(spacing: 16) {
                        TextField("+1 555 123 4567", text: $existing).keyboardType(.phonePad)
                            .font(Theme.title).padding(16).frame(width: 380)
                            .background(RoundedRectangle(cornerRadius: 16).fill(Theme.surface))
                        BigButton(title: "Use it", isWorking: working) { Task { await useExisting() } }
                    }
                }
                if let error { Text(error).font(Theme.body).foregroundStyle(Theme.decline) }
            }
            .padding(48)
        }
        .alert("Buy \(PhoneFormat.display(buying?.number) ?? "")?", isPresented: Binding(get: { buying != nil }, set: { if !$0 { buying = nil } })) {
            Button("Buy number") { if let n = buying { Task { await buy(n) } } }
            Button("Cancel", role: .cancel) { buying = nil }
        } message: {
            Text("This adds a monthly charge to your phone provider account (about $1.15/month on Twilio, plus per-minute and per-text usage). Texting also needs a one-time US carrier registration (A2P 10DLC) before texts are delivered reliably.")
        }
    }

    private func search() async {
        searching = true; defer { searching = false }
        error = nil
        do {
            results = try await model.api().availableNumbers(areaCode: areaCode)
            if results.isEmpty { error = "No numbers available in \(areaCode). Try a nearby area code." }
        } catch { self.error = error.localizedDescription }
    }

    private func buy(_ n: AvailableNumber) async {
        working = true; defer { working = false }
        do { model.apply(try await model.api().purchaseNumber(n.number)) }
        catch { self.error = error.localizedDescription }
        buying = nil
    }

    private func useExisting() async {
        guard let e164 = ContactsStore.e164(existing) else { error = "That doesn't look like a US number."; return }
        working = true; defer { working = false }
        do { model.apply(try await model.api().useExistingNumber(e164)) }
        catch { self.error = error.localizedDescription }
    }
}

private struct PeopleStep: View {
    @EnvironmentObject private var model: AppModel
    @State private var editing: Member?
    @State private var adding = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                StepHeader(title: "Who lives here?", text: "Add everyone whose phone should forward to this iPad, up to \(model.household?.maxMembers ?? 6) people. Each person can have their own Apple account and carrier.")
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 200), spacing: 24)], spacing: 24) {
                    ForEach(model.household?.members ?? []) { m in
                        Button { editing = m } label: {
                            VStack(spacing: 10) {
                                MemberAvatar(member: m, size: 110)
                                Text(m.name).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                                Text(m.carrierName).font(Theme.caption).foregroundStyle(Theme.textSecondary)
                            }
                            .frame(maxWidth: .infinity).padding(20)
                            .background(RoundedRectangle(cornerRadius: 22).fill(Theme.surface))
                        }
                        .buttonStyle(.plain)
                    }
                    if (model.household?.members.count ?? 0) < (model.household?.maxMembers ?? 6) {
                        Button { adding = true } label: {
                            VStack(spacing: 10) {
                                Image(systemName: "plus").font(.system(size: 50)).frame(width: 110, height: 110)
                                Text("Add person").font(Theme.headline)
                            }
                            .foregroundStyle(Theme.answer).frame(maxWidth: .infinity).padding(20)
                            .background(RoundedRectangle(cornerRadius: 22).stroke(Theme.answer, style: StrokeStyle(lineWidth: 3, dash: [10])))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(48)
        }
        .sheet(item: $editing) { MemberEditorView(member: $0) }
        .sheet(isPresented: $adding) { MemberEditorView(member: nil) }
    }
}

private struct ForwardingStep: View {
    @EnvironmentObject private var model: AppModel
    @State private var selectedId: String?

    var body: some View {
        let members = model.household?.members ?? []
        VStack(alignment: .leading, spacing: 0) {
            Picker("Person", selection: $selectedId) {
                ForEach(members) { Text($0.name).tag(Optional($0.id)) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 40).padding(.top, 32)
            if let m = members.first(where: { $0.id == selectedId }) {
                ForwardingGuideView(member: m).id(m.id)
            }
        }
        .onAppear { if selectedId == nil { selectedId = members.first?.id } }
    }
}

private struct TextsStep: View {
    @EnvironmentObject private var model: AppModel
    var body: some View {
        VStack(alignment: .leading, spacing: 26) {
            StepHeader(title: "About texts", text: "This is the part people most often get wrong, so it's worth saying twice.")
            Label("Texts to the house number \(PhoneFormat.display(model.household?.sharedNumber) ?? "") appear on this iPad.", systemImage: "checkmark.circle.fill")
                .font(Theme.headline).foregroundStyle(Theme.answer)
            Label("Texts to your own cell numbers still only go to your phones. Forwarding doesn't apply to texts, and no app can read them.", systemImage: "xmark.circle.fill")
                .font(Theme.headline).foregroundStyle(Theme.decline)
            Text("If you want family to reach you here by text, share the house number with them. The Forwarding step has a \"Send test text\" button for each person.")
                .font(Theme.body).foregroundStyle(Theme.textSecondary)
            Text("US carriers require a one-time registration (A2P 10DLC) for texts from app-based numbers. Until it's approved, texts you send may be blocked. Your Away README explains it.")
                .font(Theme.body).foregroundStyle(Theme.warning)
        }
        .padding(48)
    }
}

private struct DoneStep: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager
    @State private var finishing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 28) {
            StepHeader(title: "You're set.", text: "Away will show the Home screen. Leave the iPad plugged in and Away open.")
            RegistrationBadge(state: calls.registration) { calls.registerForCalls() }
            Text("Tip: turn on Guided Access (Settings → Accessibility) to keep the iPad on Away.")
                .font(Theme.body).foregroundStyle(Theme.textSecondary)
            BigButton(title: "Finish", systemImage: "house.fill", isWorking: finishing) {
                Task {
                    finishing = true
                    try? await model.updateHousehold(HouseholdPatch(onboardingComplete: true))
                    finishing = false
                    model.selectedTab = .home
                }
            }
        }
        .padding(48)
    }
}
