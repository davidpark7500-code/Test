import EventKit
import Foundation

/// Today's and tomorrow's events from the calendars on this iPad (for example a shared iCloud
/// family calendar). Read-only, and nothing is sent to the server.
@MainActor
final class CalendarStore: ObservableObject {
    struct Event: Identifiable, Equatable {
        let id: String
        let title: String
        let start: Date
        let end: Date
        let isAllDay: Bool
        let calendarName: String
    }

    @Published private(set) var events: [Event] = []
    @Published private(set) var status = EKEventStore.authorizationStatus(for: .event)
    @Published var enabled: Bool { didSet { UserDefaults.standard.set(enabled, forKey: "calendarEnabled"); Task { await reload() } } }
    private let store = EKEventStore()
    private var observer: NSObjectProtocol?

    var canRead: Bool { status == .fullAccess }

    init() {
        enabled = UserDefaults.standard.object(forKey: "calendarEnabled") as? Bool ?? false
        observer = NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { [weak self] _ in
            Task { @MainActor in await self?.reload() }
        }
    }

    func requestAccess() async {
        _ = try? await store.requestFullAccessToEvents()
        status = EKEventStore.authorizationStatus(for: .event)
        if canRead { enabled = true }
    }

    func reload() async {
        guard enabled, canRead else { events = []; return }
        let cal = Calendar.current
        let start = cal.startOfDay(for: Date())
        guard let end = cal.date(byAdding: .day, value: 2, to: start) else { return }
        let predicate = store.predicateForEvents(withStart: Date().addingTimeInterval(-30 * 60), end: end, calendars: nil)
        events = store.events(matching: predicate)
            .sorted { $0.startDate < $1.startDate }
            .prefix(8)
            .map { Event(id: $0.eventIdentifier ?? UUID().uuidString, title: $0.title ?? "Event", start: $0.startDate, end: $0.endDate,
                         isAllDay: $0.isAllDay, calendarName: $0.calendar.title) }
    }
}
