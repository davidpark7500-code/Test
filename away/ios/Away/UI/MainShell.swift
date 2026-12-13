import SwiftUI

/// Sidebar + content. Returns to Home Mode after a couple of minutes without touches,
/// so the kitchen iPad always comes back to the glanceable screen.
struct MainShell: View {
    @EnvironmentObject private var model: AppModel
    @State private var lastTouch = Date()
    private let idleTimer = Timer.publish(every: 15, on: .main, in: .common).autoconnect()
    private static let idleSeconds: TimeInterval = 120

    var body: some View {
        HStack(spacing: 0) {
            Sidebar()
            Divider().overlay(Theme.surface)
            Group {
                switch model.selectedTab {
                case .home: HomeModeView()
                case .calls: CallsView()
                case .messages: MessagesView()
                case .voicemail: VoicemailView()
                case .keypad: KeypadView()
                case .settings: SettingsView()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .simultaneousGesture(TapGesture().onEnded { lastTouch = Date() })
        .simultaneousGesture(DragGesture(minimumDistance: 10).onChanged { _ in lastTouch = Date() })
        .onChange(of: model.selectedTab) { _, _ in lastTouch = Date() }
        .onReceive(idleTimer) { now in
            if model.selectedTab != .home, model.selectedTab != .settings,
               now.timeIntervalSince(lastTouch) > Self.idleSeconds {
                model.selectedTab = .home
            }
        }
    }
}

private struct Sidebar: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        VStack(spacing: 10) {
            item(.home, "Home", "house.fill", badge: 0)
            item(.calls, "Calls", "phone.fill", badge: model.summary.missedCalls)
            item(.messages, "Texts", "message.fill", badge: model.summary.unreadTexts)
            item(.voicemail, "Voicemail", "recordingtape", badge: model.summary.newVoicemails)
            item(.keypad, "Keypad", "circle.grid.3x3.fill", badge: 0)
            Spacer()
            if !model.isLive {
                Image(systemName: "wifi.exclamationmark").font(.title2).foregroundStyle(Theme.warning)
                    .accessibilityLabel("Not connected to the server")
            }
            item(.settings, "Settings", "gearshape.fill", badge: 0)
        }
        .padding(.vertical, 24)
        .frame(width: 132)
        .background(Color(white: 0.06))
    }

    private func item(_ tab: AppModel.Tab, _ title: String, _ icon: String, badge: Int) -> some View {
        let selected = model.selectedTab == tab
        return Button { model.selectedTab = tab } label: {
            VStack(spacing: 6) {
                ZStack(alignment: .topTrailing) {
                    Image(systemName: icon).font(.system(size: 32, weight: .semibold))
                        .frame(width: 64, height: 48)
                    if badge > 0 {
                        Text("\(badge)").font(.system(size: 16, weight: .bold)).foregroundStyle(.white)
                            .padding(.horizontal, 7).padding(.vertical, 2)
                            .background(Capsule().fill(Theme.decline))
                            .offset(x: 8, y: -6)
                    }
                }
                Text(title).font(.system(size: 17, weight: .semibold, design: .rounded))
            }
            .foregroundStyle(selected ? Theme.answer : Theme.textSecondary)
            .frame(width: 112, height: 96)
            .background(RoundedRectangle(cornerRadius: 18).fill(selected ? Theme.surface : .clear))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(badge > 0 ? "\(title), \(badge) new" : title)
    }
}
