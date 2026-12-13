import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager
    @EnvironmentObject private var announcer: Announcer
    @EnvironmentObject private var calendar: CalendarStore
    @EnvironmentObject private var nightMode: NightMode
    @EnvironmentObject private var glanceStore: GlanceStore
    @State private var locating = false
    @State private var locationError: String?
    @State private var editing: Member?
    @State private var adding = false
    @State private var forwardingFor: Member?
    @State private var editingFavorites = false
    @State private var householdName = ""
    @State private var dnd = DndSettings(enabled: false, start: "22:00", end: "07:00", allowFavorites: true, allowRepeatCallers: true, quietUntil: nil)
    @State private var confirmUnpair = false
    @State private var confirmRerun = false

    var body: some View {
        NavigationStack {
            Form {
                if let h = model.household {
                    Section("Household") {
                        TextField("Household name", text: $householdName)
                            .onSubmit { Task { try? await model.updateHousehold(HouseholdPatch(householdName: householdName)) } }
                        LabeledContent("House number", value: h.sharedNumber.flatMap { PhoneFormat.display($0) } ?? "Not set")
                        LabeledContent("Time zone", value: h.timezone)
                        if h.timezone != TimeZone.current.identifier {
                            Button("Use this iPad's time zone (\(TimeZone.current.identifier))") {
                                Task { try? await model.updateHousehold(HouseholdPatch(timezone: TimeZone.current.identifier)) }
                            }
                        }
                        LabeledContent("Phone provider", value: h.provider.capitalized)
                    }

                    Section {
                        ForEach(h.members) { m in
                            HStack(spacing: 16) {
                                MemberAvatar(member: m, size: 52)
                                VStack(alignment: .leading) {
                                    Text(m.name).font(.title3.weight(.semibold))
                                    Text("\(m.carrierName) · \(PhoneFormat.display(m.cellNumber) ?? m.cellNumber)\(m.ringsIpad ? "" : " · not ringing")")
                                        .font(.subheadline).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Button("Forwarding") { forwardingFor = m }.buttonStyle(.bordered)
                                Button("Edit") { editing = m }.buttonStyle(.bordered)
                            }
                        }
                        if h.members.count < h.maxMembers {
                            Button { adding = true } label: { Label("Add person", systemImage: "person.badge.plus") }
                        }
                    } header: { Text("People (\(h.members.count) of \(h.maxMembers))") }

                    FinishPicker()
                    Section {
                        Toggle("Quiet hours", isOn: $dnd.enabled)
                        if dnd.enabled {
                            DatePicker("From", selection: timeBinding(\.start), displayedComponents: .hourAndMinute)
                            DatePicker("Until", selection: timeBinding(\.end), displayedComponents: .hourAndMinute)
                        }
                        Toggle("Favorites still ring", isOn: $dnd.allowFavorites)
                        Toggle("Ring if someone calls twice within 3 minutes", isOn: $dnd.allowRepeatCallers)
                        if let until = h.dnd.quietUntil, until > Date() {
                            HStack {
                                Text("Quiet until \(until.formatted(date: .omitted, time: .shortened))")
                                Spacer()
                                Button("Ring now") { Task { await model.setQuiet(until: nil) } }
                            }
                        }
                    } header: { Text("Do Not Disturb") } footer: {
                        Text("During quiet hours, calls go to voicemail without ringing the iPad. The schedule uses the household time zone.")
                    }
                    .onChange(of: dnd) { _, new in
                        guard new != model.household?.dnd else { return }
                        var patch = new
                        patch.quietUntil = model.household?.dnd.quietUntil
                        Task { try? await model.updateHousehold(HouseholdPatch(dnd: patch)) }
                    }

                    Section {
                        Button { editingFavorites = true } label: {
                            LabeledContent("Favorites", value: model.favorites.isEmpty ? "None" : "\(model.favorites.count)")
                        }
                    } footer: {
                        Text("Favorites ring during quiet hours and appear next to the keypad. Only the favorites you choose are sent to your Away server; the rest of your contacts stay on this iPad.")
                    }

                    Section {
                        Toggle("Say who texted", isOn: $announcer.announceTexts)
                        Toggle("Also read the message aloud", isOn: $announcer.speakContent).disabled(!announcer.announceTexts)
                        Toggle("Announce during quiet hours", isOn: $announcer.announceDuringQuietHours).disabled(!announcer.announceTexts)
                        Button("Test announcement") { announcer.test() }
                    } header: { Text("Spoken announcements") } footer: {
                        Text("Off by default: reading messages aloud means anyone in the room hears them.")
                    }

                    Section {
                        LabeledContent("Location", value: h.location?.label ?? (h.location == nil ? "Not set" : "Set"))
                        Button(locating ? "Finding this iPad…" : "Use this iPad's location") {
                            Task {
                                locating = true
                                do { try await model.setLocationFromThisIPad(); locationError = nil }
                                catch { locationError = error.localizedDescription }
                                locating = false
                            }
                        }
                        .disabled(locating)
                        if let locationError { Text(locationError).foregroundStyle(Theme.decline).font(.callout) }
                        Toggle("Weather and severe weather alerts", isOn: glanceBinding(\.weather))
                        Toggle("News headlines", isOn: glanceBinding(\.news))
                        if h.glance.news {
                            ForEach(h.newsSources) { source in
                                Toggle(source.name, isOn: newsSourceBinding(source.id))
                                    .padding(.leading, 24)
                            }
                        }
                        if calendar.canRead {
                            Toggle("Calendar (today and tomorrow)", isOn: $calendar.enabled)
                        } else {
                            Button("Show calendar events…") { Task { await calendar.requestAccess() } }
                        }
                    } header: { Text("Home screen") } footer: {
                        Text("Weather comes from the US National Weather Service; your location is stored rounded to about 1 km. Headlines are off by default. Calendar events come from calendars on this iPad (for a shared family calendar, sign this iPad into an Apple Account that has it) and never leave the iPad.")
                    }

                    Section {
                        LabeledContent("Notifications on this iPad", value: model.notificationsAllowed == false ? "Off" : "On")
                        if model.notificationsAllowed == false {
                            Button("Open iPad Settings") {
                                if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
                            }
                        }
                        LabeledContent("Server can send them", value: h.lockScreenAlerts ? "Yes" : "No (APNs key not set up)")
                        Toggle("Show who texted and what they said", isOn: Binding(
                            get: { h.notifyPreviews },
                            set: { v in Task { try? await model.updateHousehold(HouseholdPatch(notifyPreviews: v)) } }))
                    } header: { Text("Lock-screen alerts") } footer: {
                        Text("Calls always ring, even when the iPad is locked. Texts, voicemail and missed calls only alert on a locked iPad if the server has an Apple push key (see README). With previews off, the lock screen just says \"New text to the house number\".")
                    }

                    Section {
                        Toggle("Dim at night", isOn: $nightMode.dimAtNight)
                        if nightMode.dimAtNight {
                            VStack(alignment: .leading) {
                                Text("Night brightness")
                                Slider(value: $nightMode.nightBrightness, in: 0.0...0.4)
                            }
                        }
                    } header: { Text("Screen") } footer: {
                        Text("While Away is open the screen never locks. During quiet hours, after 5 minutes without a touch, it switches to a dim clock. Any touch, call or timer wakes it.")
                    }

                    Section("This iPad") {
                        LabeledContent("Calls", value: registrationText)
                        if let url = model.serverURL { LabeledContent("Server", value: url.host() ?? url.absoluteString) }
                        Button("Re-register for calls") { calls.registerForCalls() }
                        Button("Run setup again") { confirmRerun = true }
                        Button("Unpair this iPad", role: .destructive) { confirmUnpair = true }
                    }
                    Section("Set up the iPad as a kitchen phone") {
                        KioskChecklist()
                    }
                }
            }
            .navigationTitle("Settings")
            .font(.title3)
        }
        .onAppear(perform: syncFromModel)
        .onChange(of: model.household?.dnd) { _, _ in syncFromModel() }
        .sheet(item: $editing) { MemberEditorView(member: $0) }
        .sheet(isPresented: $adding) { MemberEditorView(member: nil) }
        .sheet(item: $forwardingFor) { m in
            NavigationStack {
                ForwardingGuideView(member: m)
                    .toolbar { Button("Done") { forwardingFor = nil } }
            }
        }
        .sheet(isPresented: $editingFavorites) { FavoritesEditorView() }
        .confirmationDialog("Unpair this iPad? It will stop ringing until you pair it again.", isPresented: $confirmUnpair) {
            Button("Unpair", role: .destructive) { model.unpair() }
        }
        .confirmationDialog("Go through setup again? Nothing is deleted.", isPresented: $confirmRerun) {
            Button("Run setup") { Task { try? await model.updateHousehold(HouseholdPatch(onboardingComplete: false)) } }
        }
    }

    private func glanceBinding(_ key: WritableKeyPath<GlanceSettings, Bool>) -> Binding<Bool> {
        Binding(
            get: { model.household?.glance[keyPath: key] ?? false },
            set: { v in
                guard var g = model.household?.glance else { return }
                g[keyPath: key] = v
                Task { try? await model.updateHousehold(HouseholdPatch(glance: g)); await glanceStore.refresh() }
            })
    }

    private func newsSourceBinding(_ id: String) -> Binding<Bool> {
        Binding(
            get: { model.household?.glance.newsSources.contains(id) ?? false },
            set: { on in
                guard var g = model.household?.glance else { return }
                g.newsSources.removeAll { $0 == id }
                if on { g.newsSources.append(id) }
                Task { try? await model.updateHousehold(HouseholdPatch(glance: g)); await glanceStore.refresh() }
            })
    }

    private var registrationText: String {
        switch calls.registration {
        case .registered: return "Ready"
        case let .failed(m): return "Failed: \(m)"
        case .registering: return "Connecting…"
        case .waitingForPushToken: return "Waiting for Apple push"
        case .notStarted: return "Not started"
        }
    }

    private func syncFromModel() {
        guard let h = model.household else { return }
        householdName = h.householdName
        dnd = h.dnd
    }

    /// "HH:mm" string ⇄ Date for the time pickers.
    private func timeBinding(_ key: WritableKeyPath<DndSettings, String>) -> Binding<Date> {
        Binding(
            get: {
                let parts = dnd[keyPath: key].split(separator: ":").compactMap { Int($0) }
                return Calendar.current.date(bySettingHour: parts.first ?? 0, minute: parts.count > 1 ? parts[1] : 0, second: 0, of: Date()) ?? Date()
            },
            set: { date in
                let c = Calendar.current.dateComponents([.hour, .minute], from: date)
                dnd[keyPath: key] = String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
            }
        )
    }
}

/// Pick favorites from the iPad's contacts, or type one in.
struct FavoritesEditorView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    @Environment(\.dismiss) private var dismiss
    @State private var selected: [Favorite] = []
    @State private var search = ""
    @State private var manualName = ""
    @State private var manualNumber = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                Section("Favorites (\(selected.count))") {
                    ForEach(selected) { f in
                        LabeledContent(f.name, value: PhoneFormat.display(f.number) ?? f.number)
                    }
                    .onDelete { selected.remove(atOffsets: $0) }
                    HStack {
                        TextField("Name", text: $manualName)
                        TextField("Number", text: $manualNumber).keyboardType(.phonePad)
                        Button("Add") {
                            guard let n = ContactsStore.e164(manualNumber), !manualName.isEmpty else { return }
                            add(Favorite(number: n, name: manualName))
                            manualName = ""; manualNumber = ""
                        }
                    }
                }
                if let error { Text(error).foregroundStyle(Theme.decline) }
                Section("From this iPad's contacts") {
                    if !contacts.canRead {
                        Button("Allow access to contacts") { Task { await contacts.requestAccess() } }
                        Text("Contacts stay on this iPad. Only names you add as favorites are sent to your server.")
                            .font(.footnote).foregroundStyle(.secondary)
                    } else {
                        ForEach(filtered) { entry in
                            ForEach(entry.numbers, id: \.self) { number in
                                Button {
                                    add(Favorite(number: number, name: entry.name))
                                } label: {
                                    HStack {
                                        Text(entry.name)
                                        Spacer()
                                        Text(PhoneFormat.display(number) ?? number).foregroundStyle(.secondary)
                                        if selected.contains(where: { $0.number == number }) {
                                            Image(systemName: "star.fill").foregroundStyle(Theme.warning)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .searchable(text: $search)
            .navigationTitle("Favorites")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        Task {
                            do { try await model.saveFavorites(selected); dismiss() }
                            catch { self.error = error.localizedDescription }
                        }
                    }
                }
            }
        }
        .onAppear { selected = model.favorites }
        .task { if contacts.canRead { await contacts.load() } }
        .onChange(of: contacts.status) { _, _ in Task { await contacts.load() } }
    }

    private var filtered: [ContactsStore.Entry] {
        let q = search.trimmingCharacters(in: .whitespaces)
        return q.isEmpty ? contacts.entries : contacts.entries.filter { $0.name.localizedCaseInsensitiveContains(q) }
    }

    private func add(_ f: Favorite) {
        if let i = selected.firstIndex(where: { $0.number == f.number }) { selected.remove(at: i) }
        else { selected.append(f) }
    }
}
