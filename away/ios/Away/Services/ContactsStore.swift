import Contacts
import Foundation

/// The iPad's own contacts, used only on the iPad to show names instead of numbers and to pick
/// favorites. Contacts are never uploaded; only the favorites you choose are sent to the server
/// (so quiet hours can let them through).
@MainActor
final class ContactsStore: ObservableObject {
    struct Entry: Identifiable, Hashable {
        let id: String
        let name: String
        let numbers: [String] // E.164
    }

    @Published private(set) var status: CNAuthorizationStatus = CNContactStore.authorizationStatus(for: .contacts)
    @Published private(set) var entries: [Entry] = []
    private var names: [String: String] = [:]
    private let store = CNContactStore()

    var canRead: Bool {
        if #available(iOS 18.0, *), status == .limited { return true }
        return status == .authorized
    }

    func requestAccess() async {
        _ = try? await store.requestAccess(for: .contacts)
        status = CNContactStore.authorizationStatus(for: .contacts)
        await load()
    }

    func load() async {
        guard canRead else { return }
        let keys: [CNKeyDescriptor] = [
            CNContactGivenNameKey as CNKeyDescriptor, CNContactFamilyNameKey as CNKeyDescriptor,
            CNContactOrganizationNameKey as CNKeyDescriptor, CNContactPhoneNumbersKey as CNKeyDescriptor,
        ]
        let loaded: [Entry] = await Task.detached(priority: .utility) { [store] in
            var result: [Entry] = []
            let request = CNContactFetchRequest(keysToFetch: keys)
            request.sortOrder = .givenName
            try? store.enumerateContacts(with: request) { contact, _ in
                let numbers = contact.phoneNumbers.compactMap { ContactsStore.e164($0.value.stringValue) }
                guard !numbers.isEmpty else { return }
                let full = [contact.givenName, contact.familyName].filter { !$0.isEmpty }.joined(separator: " ")
                let name = full.isEmpty ? contact.organizationName : full
                guard !name.isEmpty else { return }
                result.append(Entry(id: contact.identifier, name: name, numbers: numbers))
            }
            return result
        }.value
        entries = loaded
        var map: [String: String] = [:]
        for e in loaded { for n in e.numbers where map[n] == nil { map[n] = e.name } }
        names = map
    }

    /// Contact name for a number, if the iPad's contacts have it.
    func name(for number: String?) -> String? {
        guard let number, let e164 = Self.e164(number) else { return nil }
        return names[e164]
    }

    /// Name if known, else a formatted number.
    func display(_ number: String?) -> String {
        name(for: number) ?? PhoneFormat.display(number) ?? "Unknown"
    }

    nonisolated static func e164(_ raw: String) -> String? {
        let digits = raw.filter(\.isNumber)
        if digits.count == 10 { return "+1" + digits }
        if digits.count == 11, digits.hasPrefix("1") { return "+" + digits }
        if raw.hasPrefix("+"), (8...15).contains(digits.count) { return "+" + digits }
        return nil
    }
}
