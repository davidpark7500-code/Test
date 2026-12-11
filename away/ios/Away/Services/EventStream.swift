import Foundation

/// Listens to the server's Server-Sent Events stream and reconnects with backoff.
/// Every `data:` line carries a JSON event that includes its own `type`.
final class EventStream {
    private var task: Task<Void, Never>?

    func start(request: @escaping () throws -> URLRequest, onConnect: @escaping @MainActor () -> Void,
               onEvent: @escaping @MainActor (ServerEvent) -> Void) {
        stop()
        task = Task.detached(priority: .utility) {
            var delay: UInt64 = 2
            while !Task.isCancelled {
                do {
                    let (bytes, response) = try await URLSession.shared.bytes(for: try request())
                    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
                    delay = 2
                    await onConnect()
                    for try await line in bytes.lines {
                        guard line.hasPrefix("data:") else { continue }
                        let json = line.dropFirst(5).trimmingCharacters(in: .whitespaces)
                        if let data = json.data(using: .utf8), let event = try? APIClient.decoder.decode(ServerEvent.self, from: data) {
                            await onEvent(event)
                        }
                    }
                } catch {
                    if Task.isCancelled { return }
                }
                try? await Task.sleep(nanoseconds: delay * 1_000_000_000)
                delay = min(delay * 2, 30)
            }
        }
    }

    func stop() {
        task?.cancel()
        task = nil
    }
}
