import Foundation

struct Member: Codable, Identifiable, Hashable {
    let id: String
    var name: String
    var cellNumber: String
    var dedicatedNumber: String?
    var carrier: String?
    var ringsIpad: Bool
}

struct Household: Codable {
    let householdName: String
    let provider: String
    let sharedNumber: String?
    let ringTimeoutSeconds: Int
    let maxMembers: Int
    let members: [Member]
}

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
    let startedAt: Date
    let endedAt: Date?
    let durationSeconds: Int?
    let hasVoicemail: Bool

    var id: String { sid }
    var isMissed: Bool { direction == "inbound" && (status == .missed || status == .voicemail || status == .declined) }
}

struct PairResponse: Codable { let deviceId: String; let deviceToken: String }
/// Short-lived credentials for the active provider's voice SDK, from POST /api/token.
struct VoiceCredentials: Codable, Equatable {
    let provider: String
    let token: String
    let identity: String
    let expiresInSeconds: Int
}
struct CallsResponse: Codable { let calls: [CallLogEntry] }

/// What the iPad knows about a ringing call. Built from the custom parameters the server attaches
/// to the call invite (same keys for every provider).
struct IncomingCallInfo: Identifiable, Equatable {
    let id: UUID
    let callSid: String
    let callerNumber: String?
    let memberName: String?
    /// forwarded | dedicated | unknown-forward | direct
    let attribution: String
    let forwardedFrom: String?

    init(id: UUID, callSid: String, from: String?, parameters: [String: String]) {
        self.id = id
        self.callSid = callSid
        self.callerNumber = parameters["callerNumber"] ?? from
        self.memberName = parameters["memberName"]
        self.attribution = parameters["attribution"] ?? "direct"
        self.forwardedFrom = parameters["forwardedFrom"]
    }

    var callerDisplay: String { PhoneFormat.display(callerNumber) ?? "Unknown caller" }

    /// "For Samantha" / "House number" / "Forwarded from (555) 777-1234"
    var recipientLine: String {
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
