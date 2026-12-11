import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if !model.isPaired {
                PairingView()
            } else if let household = model.household, !household.onboardingComplete {
                OnboardingView()
            } else if model.household == nil {
                VStack(spacing: 20) {
                    ProgressView().controlSize(.large)
                    Text(model.lastError ?? "Connecting to the Away server…")
                        .font(Theme.headline).foregroundStyle(Theme.textSecondary).multilineTextAlignment(.center)
                    if model.lastError != nil {
                        BigButton(title: "Try again", systemImage: "arrow.clockwise") { Task { await model.refreshAll() } }
                    }
                }
                .padding(60)
            } else {
                MainShell()
            }

            switch calls.phase {
            case .idle: EmptyView()
            case .ringing: IncomingCallView().transition(.opacity)
            default: ActiveCallView().transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: calls.phase)
        .alert("Call", isPresented: Binding(get: { calls.lastCallError != nil }, set: { if !$0 { calls.lastCallError = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(calls.lastCallError ?? "")
        }
    }
}
