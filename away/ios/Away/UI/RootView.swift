import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager
    @EnvironmentObject private var nightMode: NightMode
    @EnvironmentObject private var timers: KitchenTimers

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

            if !timers.ringing.isEmpty, calls.phase == .idle {
                TimerDoneView().transition(.opacity)
            }

            if nightMode.isDimmed, calls.phase == .idle, timers.ringing.isEmpty {
                NightClockView()
                    .transition(.opacity)
                    .onTapGesture { nightMode.touched() }
            }

            switch calls.phase {
            case .idle: EmptyView()
            case .ringing: IncomingCallView().transition(.opacity)
            default: ActiveCallView().transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: calls.phase)
        .animation(.easeInOut(duration: 0.6), value: nightMode.isDimmed)
        .simultaneousGesture(TapGesture().onEnded { nightMode.touched() })
        .simultaneousGesture(DragGesture(minimumDistance: 5).onChanged { _ in nightMode.touched() })
        .onChange(of: calls.phase) { _, phase in if phase != .idle { nightMode.wake() } }
        .onChange(of: timers.ringing.isEmpty) { _, empty in if !empty { nightMode.wake() } }
        .alert("Call", isPresented: Binding(get: { calls.lastCallError != nil }, set: { if !$0 { calls.lastCallError = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(calls.lastCallError ?? "")
        }
    }
}
