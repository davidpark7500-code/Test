import PhotosUI
import SwiftUI

/// Texts to and from the house number. Texts sent to someone's own cell number never arrive here.
struct MessagesView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    @State private var composing = false
    @State private var newNumber = ""

    var body: some View {
        NavigationSplitView {
            VStack(spacing: 0) {
                Text("Only texts sent to the house number show up here. Texts to your own cell number stay on your phone.")
                    .font(.system(size: 17, weight: .medium)).foregroundStyle(Theme.textSecondary)
                    .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.surface)
                List(selection: $model.openThread) {
                    ForEach(model.threads) { thread in
                        ThreadRow(thread: thread).tag(thread.otherNumber)
                            .listRowBackground(Theme.background)
                    }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
                .overlay {
                    if model.threads.isEmpty {
                        Text("No texts yet.").font(Theme.headline).foregroundStyle(Theme.textSecondary)
                    }
                }
                .refreshable { await model.refreshThreads() }
            }
            .navigationTitle("Texts")
            .toolbar {
                Button { composing = true } label: { Image(systemName: "square.and.pencil").font(.title2) }
                    .accessibilityLabel("New text")
            }
            .navigationSplitViewColumnWidth(380)
        } detail: {
            if let number = model.openThread {
                ConversationView(number: number).id(number)
            } else {
                Text("Pick a conversation").font(Theme.headline).foregroundStyle(Theme.textSecondary)
            }
        }
        .navigationSplitViewStyle(.balanced)
        .task { await model.refreshThreads() }
        .alert("New text", isPresented: $composing) {
            TextField("Phone number", text: $newNumber).keyboardType(.phonePad)
            Button("Start") {
                if let e164 = ContactsStore.e164(newNumber) { model.openThread = e164 }
                newNumber = ""
            }
            Button("Cancel", role: .cancel) { newNumber = "" }
        } message: {
            Text("Texts go out from the house number.")
        }
    }
}

private struct ThreadRow: View {
    @EnvironmentObject private var contacts: ContactsStore
    let thread: ThreadSummary

    var body: some View {
        HStack(spacing: 14) {
            Circle().fill(thread.unreadCount > 0 ? Theme.answer : .clear).frame(width: 14, height: 14)
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text(contacts.display(thread.otherNumber)).font(.system(size: 24, weight: .semibold, design: .rounded))
                        .foregroundStyle(Theme.textPrimary).lineLimit(1)
                    Spacer()
                    Text(thread.lastMessage.createdAt.relative).font(.system(size: 16)).foregroundStyle(Theme.textSecondary)
                }
                Text(preview).font(.system(size: 19)).foregroundStyle(Theme.textSecondary).lineLimit(2)
            }
        }
        .padding(.vertical, 8)
    }

    private var preview: String {
        let m = thread.lastMessage
        var text = m.body.isEmpty && m.mediaCount > 0 ? "Photo" : m.body
        if m.direction == "outbound" { text = "You: " + text }
        return text
    }
}

struct ConversationView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var contacts: ContactsStore
    let number: String
    @State private var messages: [Message] = []
    @State private var draft = ""
    @State private var picks: [PhotosPickerItem] = []
    @State private var images: [Data] = []
    @State private var sending = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(contacts.display(number)).font(Theme.title).foregroundStyle(Theme.textPrimary)
                Spacer()
                Button { model.call(number) } label: {
                    Label("Call", systemImage: "phone.fill").font(Theme.headline)
                }
                .buttonStyle(.borderedProminent).tint(Theme.answer).foregroundStyle(.black)
            }
            .padding(24)

            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 10) {
                        ForEach(messages) { Bubble(message: $0).id($0.id) }
                    }
                    .padding(.horizontal, 24)
                }
                .onChange(of: messages.last?.id) { _, id in
                    if let id { withAnimation { proxy.scrollTo(id, anchor: .bottom) } }
                }
                .onAppear { if let id = messages.last?.id { proxy.scrollTo(id, anchor: .bottom) } }
            }

            if let error {
                Text(error).font(Theme.caption).foregroundStyle(Theme.decline).padding(.horizontal, 24)
            }
            if !images.isEmpty {
                ScrollView(.horizontal) {
                    HStack {
                        ForEach(images.indices, id: \.self) { i in
                            if let ui = UIImage(data: images[i]) {
                                Image(uiImage: ui).resizable().scaledToFill().frame(width: 90, height: 90)
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                                    .overlay(alignment: .topTrailing) {
                                        Button { images.remove(at: i) } label: {
                                            Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(.white, .black)
                                        }
                                    }
                            }
                        }
                    }
                    .padding(.horizontal, 24)
                }
            }
            HStack(spacing: 14) {
                PhotosPicker(selection: $picks, maxSelectionCount: 3, matching: .images) {
                    Image(systemName: "photo.on.rectangle").font(.system(size: 30)).foregroundStyle(Theme.textSecondary)
                        .frame(width: 60, height: 60)
                }
                .accessibilityLabel("Add photos")
                TextField("Text message", text: $draft, axis: .vertical)
                    .font(Theme.body).lineLimit(1...5)
                    .padding(14).background(RoundedRectangle(cornerRadius: 18).fill(Theme.surface))
                Button(action: send) {
                    Group {
                        if sending { ProgressView() } else { Image(systemName: "arrow.up").font(.system(size: 28, weight: .bold)) }
                    }
                    .foregroundStyle(.black).frame(width: 60, height: 60).background(Circle().fill(Theme.answer))
                }
                .buttonStyle(.plain)
                .disabled(sending || (draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && images.isEmpty))
                .accessibilityLabel("Send")
            }
            .padding(24)
        }
        .background(Theme.background)
        .task(id: model.messagesVersion) { await load() }
        .onChange(of: picks) { _, items in
            Task {
                var out: [Data] = []
                for item in items.prefix(3) {
                    if let raw = try? await item.loadTransferable(type: Data.self),
                       let jpeg = ImageResize.jpeg(from: raw, maxDimension: 1600, quality: 0.7) { out.append(jpeg) }
                }
                images = out
            }
        }
    }

    private func load() async {
        do {
            messages = try await model.api().thread(number)
            if messages.contains(where: { !$0.isOutgoing && $0.readAt == nil }) {
                try await model.api().markThreadRead(number)
                await model.refreshSummary()
                await model.refreshThreads()
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func send() {
        let body = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        let attachments = images.map { OutgoingAttachment(contentType: "image/jpeg", dataBase64: $0.base64EncodedString()) }
        sending = true
        error = nil
        Task {
            defer { sending = false }
            do {
                let sent = try await model.api().sendMessage(to: number, body: body, attachments: attachments)
                messages.append(sent)
                draft = ""
                images = []
                picks = []
                await model.refreshThreads()
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

private struct Bubble: View {
    let message: Message

    var body: some View {
        HStack {
            if message.isOutgoing { Spacer(minLength: 120) }
            VStack(alignment: message.isOutgoing ? .trailing : .leading, spacing: 6) {
                ForEach(message.attachments, id: \.path) { att in
                    if att.contentType.hasPrefix("image/") {
                        AuthedImage(path: att.path, contentMode: .fit)
                            .frame(maxWidth: 360, maxHeight: 360)
                            .clipShape(RoundedRectangle(cornerRadius: 16))
                    } else {
                        Label("Attachment (\(att.contentType))", systemImage: "paperclip").foregroundStyle(Theme.textSecondary)
                    }
                }
                if !message.body.isEmpty {
                    Text(message.body).font(Theme.body)
                        .foregroundStyle(message.isOutgoing ? .black : Theme.textPrimary)
                        .padding(.horizontal, 18).padding(.vertical, 12)
                        .background(RoundedRectangle(cornerRadius: 22).fill(message.isOutgoing ? Theme.answer : Theme.surface))
                        .textSelection(.enabled)
                }
                Text(footer).font(.system(size: 15)).foregroundStyle(message.failed ? Theme.decline : Theme.textSecondary)
            }
            if !message.isOutgoing { Spacer(minLength: 120) }
        }
    }

    private var footer: String {
        let time = message.createdAt.formatted(date: .omitted, time: .shortened)
        guard message.isOutgoing else { return time }
        if message.failed { return "Not delivered" + (message.error.map { ": \($0)" } ?? "") }
        switch message.status {
        case "delivered": return "\(time) · Delivered"
        case "queued", "sending", "accepted": return "Sending…"
        default: return time
        }
    }
}
