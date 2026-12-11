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
}
