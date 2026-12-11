import SwiftUI

/// Settings → Look: body color, glossy or satin, and two-tone keys.
struct FinishPicker: View {
    @EnvironmentObject private var store: FinishStore

    var body: some View {
        Section {
            VStack(alignment: .leading, spacing: 20) {
                HStack(spacing: 16) {
                    ForEach(Finish.bodyChoices) { color in
                        Button {
                            let two = store.finish.isTwoTone
                            store.finish.body = color
                            store.finish.keys = two ? Finish.accent(for: color) : color
                        } label: {
                            VStack(spacing: 8) {
                                PlasticImage(part: .key, color: color, sheen: store.finish.sheen, capInsets: PlasticImage.keyInsets)
                                    .frame(width: 72, height: 72)
                                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.accentColor, lineWidth: store.finish.body == color ? 4 : 0).padding(-6))
                                Text(color.label).font(.callout.weight(.medium))
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(color.label)
                        .accessibilityAddTraits(store.finish.body == color ? .isSelected : [])
                    }
                }
                Picker("Plastic", selection: $store.finish.sheen) {
                    ForEach(Sheen.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                Toggle(isOn: Binding(
                    get: { store.finish.isTwoTone },
                    set: { store.finish.keys = $0 ? Finish.accent(for: store.finish.body) : store.finish.body }
                )) {
                    Text("Two-tone keys and handset (\(Finish.accent(for: store.finish.body).label))")
                }
                FinishPreview(finish: store.finish).frame(height: 230)
            }
            .padding(.vertical, 8)
        } header: { Text("Look") } footer: {
            Text("Changes only this iPad. At night the whole phone dims, whatever the color.")
        }
    }
}

/// A small live preview of the chosen finish.
struct FinishPreview: View {
    let finish: Finish
    var body: some View {
        HStack(spacing: 12) {
            GlassWindow {
                Text("4:12").font(.system(size: 44, weight: .medium)).padding(20)
            }
            VStack(spacing: 10) {
                ForEach(["Texts", "Voicemail"], id: \.self) { label in
                    Button(label) {}.buttonStyle(PlasticKeyStyle(color: finish.keys, sheen: finish.sheen)).font(.headline)
                }
            }
            .frame(width: 140)
            HandsetView(finish: finish).frame(width: 70)
        }
        .padding(28)
        .background(PhoneBody(finish: finish))
        .clipShape(RoundedRectangle(cornerRadius: 24))
        .allowsHitTesting(false)
    }
}
