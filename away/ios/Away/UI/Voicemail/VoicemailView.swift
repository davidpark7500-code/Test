import AVFoundation
import SwiftUI

struct VoicemailView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var calls: CallManager
    @StateObject private var player = VoicemailPlayer()

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text("Voicemail").font(Theme.title).foregroundStyle(Theme.textPrimary)
            if model.voicemails.isEmpty {
                Spacer()
                Text("No voicemail.").font(Theme.headline).foregroundStyle(Theme.textSecondary).frame(maxWidth: .infinity)
                Spacer()
            } else {
                ScrollView {
                    LazyVStack(spacing: 12) {
                        ForEach(model.voicemails) { VoicemailRow(vm: $0, player: player) }
                    }
                }
                .refreshable { await model.refreshVoicemails() }
            }
        }
        .padding(40)
        .task { await model.refreshVoicemails() }
        .onChange(of: calls.phase) { _, phase in if phase != .idle { player.stop() } }
        .onDisappear { player.stop() }
    }
}

private struct VoicemailRow: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    let vm: Voicemail
    @ObservedObject var player: VoicemailPlayer
    @State private var confirmDelete = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 18) {
                Circle().fill(vm.isNew ? Theme.warning : .clear).frame(width: 14, height: 14)
                VStack(alignment: .leading, spacing: 4) {
                    Text(contacts.display(vm.from)).font(Theme.headline).foregroundStyle(Theme.textPrimary)
                    Text(subtitle).font(Theme.caption).foregroundStyle(Theme.textSecondary)
                }
                Spacer()
                Button { Task { await play() } } label: {
                    Group {
                        if player.loadingId == vm.id { ProgressView().tint(.black) }
                        else { Image(systemName: player.playingId == vm.id ? "stop.fill" : "play.fill").font(.system(size: 28)) }
                    }
                    .foregroundStyle(.black).frame(width: 72, height: 72).background(Circle().fill(Theme.answer))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(player.playingId == vm.id ? "Stop" : "Play")
                if let from = vm.from {
                    Button { model.call(from) } label: {
                        Image(systemName: "phone.fill").font(.system(size: 26)).foregroundStyle(Theme.textPrimary)
                            .frame(width: 72, height: 72).background(Circle().fill(Color(white: 0.2)))
                    }
                    .buttonStyle(.plain).accessibilityLabel("Call back")
                }
                Button { confirmDelete = true } label: {
                    Image(systemName: "trash").font(.system(size: 24)).foregroundStyle(Theme.decline)
                        .frame(width: 60, height: 72)
                }
                .buttonStyle(.plain).accessibilityLabel("Delete")
            }
            Text(transcript).font(Theme.body).foregroundStyle(vm.transcription == nil ? Theme.textSecondary : Theme.textPrimary)
                .padding(.leading, 32)
        }
        .padding(22)
        .background(RoundedRectangle(cornerRadius: 20).fill(Theme.surface))
        .confirmationDialog("Delete this voicemail for everyone?", isPresented: $confirmDelete) {
            Button("Delete", role: .destructive) {
                Task {
                    try? await model.api().deleteVoicemail(vm.id)
                    await model.refreshVoicemails()
                    await model.refreshSummary()
                }
            }
        }
    }

    private var subtitle: String {
        var parts = [vm.createdAt.relative]
        if let name = vm.memberName { parts.insert("For \(name)", at: 0) }
        if let d = vm.durationSeconds { parts.append(Duration.seconds(d).formatted(.time(pattern: .minuteSecond))) }
        return parts.joined(separator: " · ")
    }

    private var transcript: String {
        if let t = vm.transcription, !t.isEmpty { return "“\(t)”" }
        switch vm.transcriptionStatus {
        case "failed": return "No transcription available."
        case "pending", nil: return "Transcribing…"
        default: return "No transcription."
        }
    }

    private func play() async {
        if player.playingId == vm.id { player.stop(); return }
        await player.play(vm, api: model.api())
        if vm.isNew {
            try? await model.api().markVoicemailListened(vm.id)
            await model.refreshVoicemails()
            await model.refreshSummary()
        }
    }
}

@MainActor
final class VoicemailPlayer: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published private(set) var playingId: String?
    @Published private(set) var loadingId: String?
    private var player: AVAudioPlayer?

    func play(_ vm: Voicemail, api: APIClient) async {
        stop()
        loadingId = vm.id
        defer { loadingId = nil }
        do {
            let data = try await api.data(path: vm.audioPath)
            // Speaker, so the whole kitchen can hear it. Doesn't touch an active call's session
            // because playback stops whenever a call starts.
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
            try AVAudioSession.sharedInstance().setActive(true)
            let p = try AVAudioPlayer(data: data)
            p.delegate = self
            p.play()
            player = p
            playingId = vm.id
        } catch {
            playingId = nil
        }
    }

    func stop() {
        player?.stop()
        player = nil
        playingId = nil
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.playingId = nil; self.player = nil }
    }
}
