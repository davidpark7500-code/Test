import PhotosUI
import SwiftUI

/// Add or edit one household member.
struct MemberEditorView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let member: Member?
    var onSaved: (Member) -> Void = { _ in }

    @State private var name = ""
    @State private var cell = ""
    @State private var carrier = "att"
    @State private var ringsIpad = true
    @State private var dedicated = ""
    @State private var photoItem: PhotosPickerItem?
    @State private var photoData: Data?
    @State private var saving = false
    @State private var error: String?
    @State private var confirmDelete = false

    static let carriers: [(id: String, name: String)] = [("att", "AT&T"), ("verizon", "Verizon"), ("tmobile", "T-Mobile")]

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        Spacer()
                        PhotosPicker(selection: $photoItem, matching: .images) {
                            ZStack {
                                if let photoData, let ui = UIImage(data: photoData) {
                                    Image(uiImage: ui).resizable().scaledToFill().frame(width: 120, height: 120).clipShape(Circle())
                                } else if let member {
                                    MemberAvatar(member: member, size: 120)
                                } else {
                                    Circle().fill(Theme.surface).frame(width: 120, height: 120)
                                        .overlay(Image(systemName: "camera.fill").font(.largeTitle).foregroundStyle(Theme.textSecondary))
                                }
                            }
                        }
                        Spacer()
                    }
                    .listRowBackground(Color.clear)
                }
                Section("Name") {
                    TextField("Name", text: $name).font(Theme.body).textContentType(.name)
                }
                Section {
                    TextField("Cell number", text: $cell).font(Theme.body).keyboardType(.phonePad)
                    Picker("Carrier", selection: $carrier) {
                        ForEach(Self.carriers, id: \.id) { Text($0.name).tag($0.id) }
                    }
                    .font(Theme.body)
                } header: { Text("Their cell phone") } footer: {
                    Text("Calls this phone doesn't answer get forwarded to the house number. Texts to this number still only go to the phone.")
                }
                Section {
                    Toggle("Ring the iPad for their calls", isOn: $ringsIpad).font(Theme.body)
                } footer: {
                    Text("Off: their forwarded calls go straight to the house voicemail without ringing.")
                }
                Section {
                    TextField("Optional, e.g. +15551234567", text: $dedicated).font(Theme.body).keyboardType(.phonePad)
                } header: { Text("Dedicated forwarding number") } footer: {
                    Text("Only if the forwarding test says the carrier doesn't tell us whose phone forwarded. Buy a second number in your phone provider's console (about $1.15/month on Twilio), run the configure script, then enter it here and forward this person's phone to it instead.")
                }
                if let error {
                    Section { Text(error).foregroundStyle(Theme.decline) }
                }
                if member != nil {
                    Section {
                        Button("Remove \(member?.name ?? "")", role: .destructive) { confirmDelete = true }
                    } footer: {
                        Text("Also turn forwarding off on their phone, or their unanswered calls will keep coming to the house number.")
                    }
                }
            }
            .navigationTitle(member == nil ? "Add person" : "Edit \(member!.name)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(saving ? "Saving…" : "Save") { Task { await save() } }
                        .disabled(saving || name.trimmingCharacters(in: .whitespaces).isEmpty || cell.isEmpty)
                }
            }
            .confirmationDialog("Remove \(member?.name ?? "")?", isPresented: $confirmDelete) {
                Button("Remove", role: .destructive) {
                    Task {
                        guard let member else { return }
                        do {
                            try await model.api().deleteMember(member.id)
                            await model.refreshHousehold()
                            dismiss()
                        } catch { self.error = error.localizedDescription }
                    }
                }
            }
        }
        .onAppear {
            guard let member else { return }
            name = member.name
            cell = PhoneFormat.display(member.cellNumber) ?? member.cellNumber
            carrier = member.carrier ?? "att"
            ringsIpad = member.ringsIpad
            dedicated = member.dedicatedNumber ?? ""
        }
        .onChange(of: photoItem) { _, item in
            Task {
                if let raw = try? await item?.loadTransferable(type: Data.self) {
                    photoData = ImageResize.jpeg(from: raw, maxDimension: 256)
                }
            }
        }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        error = nil
        guard let e164 = ContactsStore.e164(cell) else { error = "Enter a 10-digit US cell number."; return }
        let dedicatedE164: String
        if dedicated.trimmingCharacters(in: .whitespaces).isEmpty { dedicatedE164 = "" }
        else if let d = ContactsStore.e164(dedicated) { dedicatedE164 = d }
        else { error = "The dedicated number doesn't look like a US number."; return }
        do {
            var saved: Member
            if let member {
                saved = try await model.api().updateMember(member.id, MemberPatch(
                    name: name, cellNumber: e164, dedicatedNumber: dedicatedE164, carrier: carrier, ringsIpad: ringsIpad))
            } else {
                saved = try await model.api().addMember(name: name, cellNumber: e164, carrier: carrier)
                if !ringsIpad || !dedicatedE164.isEmpty {
                    saved = try await model.api().updateMember(saved.id, MemberPatch(
                        dedicatedNumber: dedicatedE164.isEmpty ? nil : dedicatedE164, ringsIpad: ringsIpad))
                }
            }
            if let photoData {
                try await model.api().setMemberPhoto(saved.id, jpeg: photoData)
                ImageCache.shared.remove("/api/members/\(saved.id)/photo")
            }
            await model.refreshHousehold()
            onSaved(saved)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
