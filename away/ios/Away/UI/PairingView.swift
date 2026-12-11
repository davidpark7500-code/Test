import SwiftUI

/// Connects this iPad to your Away server. The server holds all phone-provider credentials;
/// the iPad only gets a revocable device token.
struct PairingView: View {
    @EnvironmentObject private var model: AppModel
    @State private var server = ""
    @State private var code = ""
    @State private var working = false

    var body: some View {
        HStack(alignment: .top, spacing: 60) {
            VStack(alignment: .leading, spacing: 20) {
                Text("Away").font(Theme.hero).foregroundStyle(Theme.textPrimary)
                Text("Pair this iPad with your household's Away server.")
                    .font(Theme.headline).foregroundStyle(Theme.textSecondary)
                VStack(alignment: .leading, spacing: 12) {
                    step(1, "Start the server and ngrok on your computer.")
                    step(2, "Run  npm run pair  in the server folder.")
                    step(3, "Enter the https address and the 6-digit code here.")
                }
                .padding(.top, 10)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            VStack(alignment: .leading, spacing: 22) {
                field("Server address", text: $server, prompt: "https://your-name.ngrok-free.app", keyboard: .URL)
                field("Pairing code", text: $code, prompt: "123456", keyboard: .numberPad)
                if let error = model.lastError {
                    Text(error).font(Theme.caption).foregroundStyle(Theme.warning)
                }
                Button {
                    working = true
                    Task {
                        await model.pair(serverAddress: server, code: code)
                        working = false
                    }
                } label: {
                    HStack {
                        if working { ProgressView().tint(.black) }
                        Text(working ? "Pairing…" : "Pair this iPad")
                    }
                    .font(Theme.headline)
                    .foregroundStyle(.black)
                    .frame(maxWidth: .infinity, minHeight: 80)
                    .background(RoundedRectangle(cornerRadius: 20).fill(Theme.answer))
                }
                .buttonStyle(.plain)
                .disabled(working || server.isEmpty || code.count != 6)
                .opacity(working || server.isEmpty || code.count != 6 ? 0.5 : 1)
            }
            .frame(maxWidth: 560)
        }
        .padding(60)
    }

    private func step(_ n: Int, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 14) {
            Text("\(n)").font(Theme.headline).foregroundStyle(Theme.answer)
            Text(text).font(Theme.body).foregroundStyle(Theme.textPrimary)
        }
    }

    private func field(_ label: String, text: Binding<String>, prompt: String, keyboard: UIKeyboardType) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(label).font(Theme.caption).foregroundStyle(Theme.textSecondary)
            TextField("", text: text, prompt: Text(prompt).foregroundStyle(Color(white: 0.4)))
                .font(Theme.headline)
                .keyboardType(keyboard)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .padding(18)
                .background(RoundedRectangle(cornerRadius: 16).fill(Theme.surface))
                .foregroundStyle(Theme.textPrimary)
        }
    }
}
