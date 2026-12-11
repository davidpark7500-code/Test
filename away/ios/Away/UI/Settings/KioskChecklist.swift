import SwiftUI

/// The iPad settings that decide whether Away keeps working unattended. Apps can't change these
/// themselves, so this lists them in order of importance.
struct KioskChecklist: View {
    private let items: [(String, String)] = [
        ("Keep it plugged in", "Away keeps the screen on while it's open, which drains the battery in a few hours otherwise."),
        ("Guided Access: on, Display Auto-Lock: Never", "Settings → Accessibility → Guided Access. Open Away and triple-click the top button to start. This keeps Away in front so the big call screen, live texts and announcements work. Guided Access ends after a restart, so start it again after updates."),
        ("Auto-Lock: Never", "Settings → Display & Brightness → Auto-Lock. A backup if Guided Access is off."),
        ("Focus / Do Not Disturb: off, or allow Away", "A Focus on the iPad can silence Away's calls and alerts. Use Away's own quiet hours instead."),
        ("Notifications for Away: allowed", "Needed for timers and lock-screen alerts."),
        ("Software updates: install manually", "Settings → General → Software Update → Automatic Updates. An overnight update restarts the iPad; until someone unlocks it once, Away can't ring."),
        ("Volume up, silent mode off", "Calls use the ringer volume. Test with a call after setting it."),
    ]

    var body: some View {
        ForEach(Array(items.enumerated()), id: \.offset) { i, item in
            HStack(alignment: .top, spacing: 14) {
                Text("\(i + 1)").font(.headline).frame(width: 28, height: 28).background(Circle().fill(Color(white: 0.25)))
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.0).font(.headline)
                    Text(item.1).font(.callout).foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 4)
        }
    }
}
