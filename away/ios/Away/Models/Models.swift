import Foundation

// MARK: - Household

struct Member: Codable, Identifiable, Hashable {
    let id: String
    var name: String
    var cellNumber: String
    var dedicatedNumber: String?
    var carrier: String?
    var ringsIpad: Bool
    var isHome: Bool
    var hasPhoto: Bool

    var carrierName: String {
        switch carrier {
        case "att": return "AT&T"
        case "verizon": return "Verizon"
        case "tmobile": return "T-Mobile"
        default: return "Carrier not set"
        }
    }
}

struct DndSettings: Codable, Equatable {
    var enabled: Bool
    /// "HH:MM", 24-hour, household time zone.
    var start: String
    var end: String
    var allowFavorites: Bool
    var allowRepeatCallers: Bool
    var quietUntil: Date?
}

struct Household: Codable {
    let householdName: String
    let provider: String
    let sharedNumber: String?
    let timezone: String
    let dnd: DndSettings
    let quietNow: Bool
    let onboardingComplete: Bool
    let ringTimeoutSeconds: Int
    let maxMembers: Int
    let members: [Member]
}

struct HouseholdPatch: Encodable {
    var householdName: String?
    var timezone: String?
    var dnd: DndSettings?
    var onboardingComplete: Bool?
}

struct Summary: Codable, Equatable {
    let missedCalls: Int
    let unreadTexts: Int
    let newVoicemails: Int
    let quietNow: Bool

    static let empty = Summary(missedCalls: 0, unreadTexts: 0, newVoicemails: 0, quietNow: false)
}

struct Favorite: Codable, Hashable, Identifiable {
    var number: String
    var name: String
    var id: String { number }
}

struct AvailableNumber: Codable, Hashable, Identifiable {
    let number: String
    let locality: String?
    let region: String?
    var id: String { number }
}

// MARK: - Calls & voicemail

struct CallLogEntry: Codable, Identifiable, Hashable {
    enum Status: String, Codable {
        case ringing, answered, missed, voicemail, declined, completed, failed
    }
    let sid: String
    let direction: String
    let from: String?
    let to: String?
    let forwardedFrom: String?
    let memberId: String?
    let memberName: String?
    let attribution: String
    let status: Status
    let note: String?
    let startedAt: Date
    let endedAt: Date?
    let durationSeconds: Int?
    let hasVoicemail: Bool
    let seen: Bool

    var id: String { sid }
    var isInbound: Bool { direction == "inbound" }
    var isMissed: Bool { isInbound && (status == .missed || status == .voicemail || status == .declined) }
    /// The other party's number.
    var otherNumber: String? { isInbound ? from : to }
}

struct Voicemail: Codable, Identifiable, Hashable {
    let id: String
    let callSid: String
    let from: String?
    let memberId: String?
    let memberName: String?
    let durationSeconds: Int?
    let transcription: String?
    let transcriptionStatus: String?
    let createdAt: Date
    let listenedAt: Date?
    let audioPath: String

    var isNew: Bool { listenedAt == nil }
}

// MARK: - Texts

struct Attachment: Codable, Hashable {
    let contentType: String
    /// Authenticated server path, e.g. /api/messages/<id>/media/0
    let path: String
}

struct Message: Codable, Identifiable, Hashable {
    let id: String
    let direction: String
    let otherNumber: String
    let body: String
    let status: String
    let error: String?
    let createdAt: Date
    let readAt: Date?
    let attachments: [Attachment]

    var isOutgoing: Bool { direction == "outbound" }
    var failed: Bool { status == "failed" || status == "undelivered" }
}

struct ThreadSummary: Codable, Identifiable, Hashable {
    struct Last: Codable, Hashable {
        let id: String
        let direction: String
        let body: String
        let status: String
        let createdAt: Date
        let mediaCount: Int
    }
    let otherNumber: String
    let lastMessage: Last
    let unreadCount: Int
    var id: String { otherNumber }
}

struct OutgoingAttachment: Encodable {
    let contentType: String
    let dataBase64: String
}

// MARK: - Onboarding

struct DialStep: Codable, Hashable {
    let label: String
    let dial: String
}

struct ForwardingGuide: Codable {
    struct RingDelay: Codable { let configurable: Bool; let seconds: Int; let note: String }
    let carrier: String
    let carrierName: String
    let houseNumber: String
    let enable: [DialStep]
    let check: [DialStep]
    let disable: [DialStep]
    let ringDelay: RingDelay
    let estimatedCallerWaitSeconds: Int
    let notes: [String]
    let confidence: String
}

struct ForwardingTest: Codable, Identifiable, Equatable {
    let id: String
    let memberId: String
    let status: String
    let attribution: String?
    let detail: String?

    var isPending: Bool { status == "pending" }
    var passed: Bool { status == "passed" }
    var attributionWorks: Bool { passed && attribution != "unidentified" }
}

struct DialCheck: Codable {
    let ok: Bool
    let number: String?
    let reason: String?
    let message: String?
}

// MARK: - Misc server responses

struct PairResponse: Codable { let deviceId: String; let deviceToken: String }
struct CallsResponse: Codable { let calls: [CallLogEntry] }
struct VoicemailsResponse: Codable { let voicemails: [Voicemail] }
struct ThreadsResponse: Codable { let threads: [ThreadSummary] }
struct ThreadResponse: Codable { let otherNumber: String; let messages: [Message] }
struct FavoritesResponse: Codable { let favorites: [Favorite] }
struct NumbersResponse: Codable { let numbers: [AvailableNumber] }

/// Short-lived credentials for the active provider's voice SDK, from POST /api/token.
struct VoiceCredentials: Codable, Equatable {
    let provider: String
    let token: String
    let identity: String
    let expiresInSeconds: Int
}

/// Live update from GET /api/events.
struct ServerEvent: Decodable {
    let type: String
    let messageId: String?
    let from: String?
    let callId: String?
    let voicemailId: String?
    let testId: String?
    let memberId: String?
    let status: String?
}

// MARK: - Calls on this iPad

/// What the iPad knows about a call in progress. For incoming calls it's built from the custom
/// parameters the server attaches to the invite (same keys for every provider).
struct CallInfo: Identifiable, Equatable {
    let id: UUID
    let isOutgoing: Bool
    let callerNumber: String?
    let memberName: String?
    /// forwarded | dedicated | unknown-forward | direct | outbound
    let attribution: String
    let forwardedFrom: String?
    /// Contact name for callerNumber, filled in by the app.
    var contactName: String?

    static func incoming(id: UUID, from: String?, parameters: [String: String]) -> CallInfo {
        CallInfo(id: id, isOutgoing: false,
                 callerNumber: parameters["callerNumber"] ?? from,
                 memberName: parameters["memberName"],
                 attribution: parameters["attribution"] ?? "direct",
                 forwardedFrom: parameters["forwardedFrom"])
    }

    static func outgoing(id: UUID, to number: String) -> CallInfo {
        CallInfo(id: id, isOutgoing: true, callerNumber: number, memberName: nil, attribution: "outbound", forwardedFrom: nil)
    }

    var callerDisplay: String { contactName ?? PhoneFormat.display(callerNumber) ?? "Unknown caller" }

    /// "For Samantha" / "House number" / "Forwarded from (555) 777-1234" / "From the house number"
    var recipientLine: String {
        if isOutgoing { return "Calling from the house number" }
        if let memberName { return "For \(memberName)" }
        switch attribution {
        case "unknown-forward": return "Forwarded from \(PhoneFormat.display(forwardedFrom) ?? "another phone")"
        default: return "House number"
        }
    }

    /// Shown by the system call UI (banner / lock screen).
    var callKitName: String {
        if let memberName { return "\(callerDisplay) · for \(memberName)" }
        return callerDisplay
    }
}
