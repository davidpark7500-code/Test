import AudioToolbox
import Foundation
import UserNotifications

/// Kitchen timers. They run on the iPad only. Each one also schedules a local notification, so it
/// still goes off if the iPad is locked or Away is in the background.
@MainActor
final class KitchenTimers: ObservableObject {
    struct Item: Identifiable, Codable, Equatable {
        let id: UUID
        var label: String
        let duration: TimeInterval
        let endsAt: Date
        var remaining: TimeInterval { max(0, endsAt.timeIntervalSinceNow) }
    }

    @Published private(set) var items: [Item] = []
    /// Timers that have finished and are ringing until someone taps "Stop".
    @Published private(set) var ringing: [Item] = []
    private var tick: Timer?
    private var alarmTimer: Timer?
    private static let storeKey = "kitchenTimers"

    init() {
        if let data = UserDefaults.standard.data(forKey: Self.storeKey),
           let saved = try? JSONDecoder().decode([Item].self, from: data) {
            items = saved.filter { $0.endsAt > Date().addingTimeInterval(-60) }
        }
        startTicking()
    }

    func add(minutes: Double, label: String? = nil) {
        let item = Item(id: UUID(), label: label ?? Self.defaultLabel(minutes), duration: minutes * 60,
                        endsAt: Date().addingTimeInterval(minutes * 60))
        items.append(item)
        items.sort { $0.endsAt < $1.endsAt }
        schedule(item)
        save()
        startTicking()
    }

    func cancel(_ item: Item) {
        items.removeAll { $0.id == item.id }
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [item.id.uuidString])
        save()
    }

    func stopRinging() {
        ringing = []
        alarmTimer?.invalidate()
        alarmTimer = nil
    }

    private func startTicking() {
        guard tick == nil else { return }
        tick = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.check() }
        }
    }

    private func check() {
        let done = items.filter { $0.remaining <= 0 }
        guard !done.isEmpty else { objectWillChange.send(); return }
        items.removeAll { $0.remaining <= 0 }
        ringing.append(contentsOf: done)
        save()
        startAlarm()
    }

    /// Repeats the system alarm sound every 2 s for up to 2 minutes, until stopped.
    private func startAlarm() {
        guard alarmTimer == nil else { return }
        var count = 0
        AudioServicesPlayAlertSound(SystemSoundID(1005))
        alarmTimer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] t in
            count += 1
            if count > 60 { t.invalidate(); Task { @MainActor in self?.alarmTimer = nil } ; return }
            AudioServicesPlayAlertSound(SystemSoundID(1005))
        }
    }

    private func schedule(_ item: Item) {
        let content = UNMutableNotificationContent()
        content.title = "Timer done"
        content.body = item.label
        content.sound = .default
        content.interruptionLevel = .timeSensitive
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, item.remaining), repeats: false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: item.id.uuidString, content: content, trigger: trigger))
    }

    private func save() {
        UserDefaults.standard.set(try? JSONEncoder().encode(items), forKey: Self.storeKey)
    }

    static func defaultLabel(_ minutes: Double) -> String {
        minutes < 1 ? "\(Int(minutes * 60))-second timer" : "\(Int(minutes))-minute timer"
    }
}
