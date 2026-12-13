import SwiftUI

struct KeypadView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    @State private var digits = ""

    private let keys: [(String, String)] = [
        ("1", ""), ("2", "ABC"), ("3", "DEF"),
        ("4", "GHI"), ("5", "JKL"), ("6", "MNO"),
        ("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ"),
        ("*", ""), ("0", "+"), ("#", ""),
    ]

    var body: some View {
        HStack(alignment: .top, spacing: 48) {
            VStack(spacing: 22) {
                Text(digits.isEmpty ? " " : PhoneFormat.typing(digits))
                    .font(.system(size: 52, weight: .semibold, design: .rounded)).monospacedDigit()
                    .foregroundStyle(Theme.textPrimary).lineLimit(1).minimumScaleFactor(0.5)
                    .frame(height: 64)
                if let name = contacts.name(for: ContactsStore.e164(digits)) {
                    Text(name).font(Theme.headline).foregroundStyle(Theme.textSecondary)
                }
                LazyVGrid(columns: Array(repeating: GridItem(.fixed(118), spacing: 26), count: 3), spacing: 20) {
                    ForEach(keys.indices, id: \.self) { i in
                        let key = keys[i]
                        Button { if digits.count < 20 { digits.append(key.0) } } label: {
                            VStack(spacing: 0) {
                                Text(key.0).font(.system(size: 46, weight: .medium, design: .rounded))
                                Text(key.1).font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.textSecondary)
                            }
                            .foregroundStyle(Theme.textPrimary)
                            .frame(width: 118, height: 118)
                            .background(Circle().fill(Theme.surface))
                        }
                        .buttonStyle(.plain)
                        .simultaneousGesture(LongPressGesture().onEnded { _ in if key.0 == "0" { digits.append("+") } })
                    }
                }
                HStack(spacing: 26) {
                    Color.clear.frame(width: 118, height: 1)
                    Button { if !digits.isEmpty { model.call(digits) } } label: {
                        Image(systemName: "phone.fill").font(.system(size: 46)).foregroundStyle(.white)
                            .frame(width: 118, height: 118).background(Circle().fill(Theme.answer))
                    }
                    .buttonStyle(.plain).accessibilityLabel("Call")
                    Button { if !digits.isEmpty { digits.removeLast() } } label: {
                        Image(systemName: "delete.left.fill").font(.system(size: 36)).foregroundStyle(Theme.textSecondary)
                            .frame(width: 118, height: 118)
                    }
                    .buttonStyle(.plain).accessibilityLabel("Delete")
                    .simultaneousGesture(LongPressGesture().onEnded { _ in digits = "" })
                }
                Text("Calls go out from the house number \(PhoneFormat.display(model.household?.sharedNumber) ?? "").")
                    .font(Theme.caption).foregroundStyle(Theme.textSecondary)
                Text("911 can't be called from this iPad. Use a cell phone or landline.")
                    .font(Theme.caption).foregroundStyle(Theme.warning)
            }
            .frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 14) {
                Text("Favorites").font(Theme.headline).foregroundStyle(Theme.textSecondary)
                if model.favorites.isEmpty {
                    Text("Add favorites in Settings.").font(Theme.body).foregroundStyle(Theme.textSecondary)
                }
                ScrollView {
                    VStack(spacing: 10) {
                        ForEach(model.favorites) { fav in
                            Button { model.call(fav.number) } label: {
                                HStack {
                                    VStack(alignment: .leading) {
                                        Text(fav.name).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                                        Text(PhoneFormat.display(fav.number) ?? fav.number).font(Theme.caption).foregroundStyle(Theme.textSecondary)
                                    }
                                    Spacer()
                                    Image(systemName: "phone.fill").font(.title).foregroundStyle(Theme.answer)
                                }
                                .padding(18).background(RoundedRectangle(cornerRadius: 18).fill(Theme.surface))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .frame(width: 360)
        }
        .padding(40)
    }
}
