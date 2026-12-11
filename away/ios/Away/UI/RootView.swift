import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if model.isPaired {
                DashboardView()
            } else {
                PairingView()
            }
            if case .ringing = calls.phase {
                IncomingCallView()
                    .transition(.opacity)
            } else if calls.phase != .idle {
                ActiveCallView()
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: calls.phase)
    }
}
