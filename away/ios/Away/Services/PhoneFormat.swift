import Foundation

enum PhoneFormat {
    /// +15551234567 → (555) 123-4567. Leaves anything else as-is.
    static func display(_ e164: String?) -> String? {
        guard let e164, !e164.isEmpty else { return nil }
        let digits = e164.filter(\.isNumber)
        let ten: Substring
        if digits.count == 11, digits.hasPrefix("1") { ten = digits.dropFirst() }
        else if digits.count == 10 { ten = Substring(digits) }
        else { return e164 }
        let a = ten.prefix(3), b = ten.dropFirst(3).prefix(3), c = ten.suffix(4)
        return "(\(a)) \(b)-\(c)"
    }

    /// Formats digits as they're typed on the keypad: 555 → 555, 5551234 → 555-1234, 10 digits → (555) 123-4567.
    static func typing(_ raw: String) -> String {
        guard raw.allSatisfy(\.isNumber) else { return raw }
        var d = raw
        var lead = ""
        if d.count == 11, d.hasPrefix("1") { lead = "1 "; d = String(d.dropFirst()) }
        let a = String(d.prefix(3)), b = String(d.dropFirst(3).prefix(3)), c = String(d.dropFirst(6))
        switch d.count {
        case 0...3: return lead + d
        case 4...7: return lead + a + "-" + String(d.dropFirst(3))
        case 8...10: return lead + "(" + a + ") " + b + "-" + c
        default: return raw
        }
    }
}
