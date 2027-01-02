import CommonCrypto
import CryptoKit
import Foundation

enum Crypto {
    static func install(on core: CoreRuntime) {
        core.answer("crypto.uuid") { _ in UUID().uuidString.lowercased() }
        core.answer("crypto.random") { random($0.int("size")).base64EncodedString() }
        core.answer("crypto.seal") { args in
            let box = try AES.GCM.seal(args.bytes("data"), using: SymmetricKey(data: args.bytes("key")), nonce: AES.GCM.Nonce(data: args.bytes("iv")), authenticating: args.bytes("aad"))
            return ["data": box.ciphertext.base64EncodedString(), "tag": box.tag.base64EncodedString()]
        }
        core.answer("crypto.open") { args in
            let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: args.bytes("iv")), ciphertext: args.bytes("data"), tag: args.bytes("tag"))
            return try AES.GCM.open(box, using: SymmetricKey(data: args.bytes("key")), authenticating: args.bytes("aad")).base64EncodedString()
        }
        core.answerLater("crypto.scrypt") { args, done in
            DispatchQueue.global(qos: .userInitiated).async {
                done(Result { try scrypt(password: Data(args.string("password").utf8), salt: args.bytes("salt"), n: args.int("N"), r: args.int("r"), p: args.int("p"), length: args.int("length")).base64EncodedString() })
            }
        }
    }

    static func random(_ size: Int) -> Data {
        var bytes = Data(count: max(0, size))
        let status = bytes.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, $0.count, $0.baseAddress!) }
        // Going on with predictable bytes would be worse than stopping.
        precondition(size <= 0 || status == errSecSuccess, "The system gave no random bytes")
        return bytes
    }

    private static func pbkdf2(_ password: Data, _ salt: Data, _ length: Int) throws -> Data {
        var out = Data(count: length)
        let status = out.withUnsafeMutableBytes { out in
            password.withUnsafeBytes { password in
                salt.withUnsafeBytes { salt in
                    CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password.baseAddress?.assumingMemoryBound(to: CChar.self), password.count, salt.baseAddress?.assumingMemoryBound(to: UInt8.self), salt.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 1, out.baseAddress!.assumingMemoryBound(to: UInt8.self), length)
                }
            }
        }
        guard status == kCCSuccess else { throw HostError("The key could not be made") }
        return out
    }

    /// RFC 7914. The system has no scrypt, and the desktop's sync files are locked with it.
    static func scrypt(password: Data, salt: Data, n: Int, r: Int, p: Int, length: Int) throws -> Data {
        guard n > 1, n & (n - 1) == 0, n <= 1 << 20, (1...32).contains(r), (1...16).contains(p), (1...1024).contains(length) else { throw HostError("Unsupported key settings") }
        var block = try pbkdf2(password, salt, p * 128 * r)
        let words = 32 * r
        let v = UnsafeMutablePointer<UInt32>.allocate(capacity: words * n)
        let x = UnsafeMutablePointer<UInt32>.allocate(capacity: words)
        let y = UnsafeMutablePointer<UInt32>.allocate(capacity: words)
        defer {
            v.deallocate()
            x.deallocate()
            y.deallocate()
        }
        block.withUnsafeMutableBytes { raw in
            for lane in 0..<p {
                let part = raw.baseAddress!.advanced(by: lane * 128 * r)
                for i in 0..<words { x[i] = UInt32(littleEndian: part.loadUnaligned(fromByteOffset: i * 4, as: UInt32.self)) }
                for i in 0..<n {
                    (v + i * words).update(from: x, count: words)
                    mix(x, y, r)
                }
                for _ in 0..<n {
                    let j = Int(x[words - 16]) & (n - 1)
                    let from = v + j * words
                    for k in 0..<words { x[k] ^= from[k] }
                    mix(x, y, r)
                }
                for i in 0..<words { part.storeBytes(of: x[i].littleEndian, toByteOffset: i * 4, as: UInt32.self) }
            }
        }
        return try pbkdf2(password, block, length)
    }

    /// scryptBlockMix: x is mixed in place, y is room to work in.
    private static func mix(_ x: UnsafeMutablePointer<UInt32>, _ y: UnsafeMutablePointer<UInt32>, _ r: Int) {
        withUnsafeTemporaryAllocation(of: UInt32.self, capacity: 16) { t in
            let t = t.baseAddress!
            t.update(from: x + (2 * r - 1) * 16, count: 16)
            for i in 0..<(2 * r) {
                let from = x + i * 16
                for k in 0..<16 { t[k] ^= from[k] }
                salsa(t)
                (y + ((i & 1) * r + i / 2) * 16).update(from: t, count: 16)
            }
            x.update(from: y, count: 32 * r)
        }
    }

    @inline(__always) private static func turn(_ a: UInt32, _ by: UInt32) -> UInt32 { (a << by) | (a >> (32 - by)) }

    /// Salsa20/8.
    private static func salsa(_ b: UnsafeMutablePointer<UInt32>) {
        var (x0, x1, x2, x3, x4, x5, x6, x7) = (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7])
        var (x8, x9, x10, x11, x12, x13, x14, x15) = (b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15])
        for _ in 0..<4 {
            x4 ^= turn(x0 &+ x12, 7); x8 ^= turn(x4 &+ x0, 9); x12 ^= turn(x8 &+ x4, 13); x0 ^= turn(x12 &+ x8, 18)
            x9 ^= turn(x5 &+ x1, 7); x13 ^= turn(x9 &+ x5, 9); x1 ^= turn(x13 &+ x9, 13); x5 ^= turn(x1 &+ x13, 18)
            x14 ^= turn(x10 &+ x6, 7); x2 ^= turn(x14 &+ x10, 9); x6 ^= turn(x2 &+ x14, 13); x10 ^= turn(x6 &+ x2, 18)
            x3 ^= turn(x15 &+ x11, 7); x7 ^= turn(x3 &+ x15, 9); x11 ^= turn(x7 &+ x3, 13); x15 ^= turn(x11 &+ x7, 18)
            x1 ^= turn(x0 &+ x3, 7); x2 ^= turn(x1 &+ x0, 9); x3 ^= turn(x2 &+ x1, 13); x0 ^= turn(x3 &+ x2, 18)
            x6 ^= turn(x5 &+ x4, 7); x7 ^= turn(x6 &+ x5, 9); x4 ^= turn(x7 &+ x6, 13); x5 ^= turn(x4 &+ x7, 18)
            x11 ^= turn(x10 &+ x9, 7); x8 ^= turn(x11 &+ x10, 9); x9 ^= turn(x8 &+ x11, 13); x10 ^= turn(x9 &+ x8, 18)
            x12 ^= turn(x15 &+ x14, 7); x13 ^= turn(x12 &+ x15, 9); x14 ^= turn(x13 &+ x12, 13); x15 ^= turn(x14 &+ x13, 18)
        }
        b[0] &+= x0; b[1] &+= x1; b[2] &+= x2; b[3] &+= x3; b[4] &+= x4; b[5] &+= x5; b[6] &+= x6; b[7] &+= x7
        b[8] &+= x8; b[9] &+= x9; b[10] &+= x10; b[11] &+= x11; b[12] &+= x12; b[13] &+= x13; b[14] &+= x14; b[15] &+= x15
    }
}

/// The key for everything Aether encrypts on this iPhone (API keys, the sync password). It stays
/// in the Keychain of this device: it is in no backup and on no other device.
enum DeviceKey {
    private static let query: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: "app.aether.browser",
        kSecAttrAccount: "device-key",
    ]
    private static let lock = NSLock()
    private static var kept: SymmetricKey?

    static func install(on core: CoreRuntime) {
        core.answer("keychain.available") { _ in (try? key()) != nil }
        core.answer("keychain.seal") { args in
            guard let sealed = try AES.GCM.seal(Data(args.string("text").utf8), using: key()).combined else { throw HostError("Not encrypted") }
            return sealed.base64EncodedString()
        }
        core.answer("keychain.open") { args in
            String(decoding: try AES.GCM.open(AES.GCM.SealedBox(combined: args.bytes("data")), using: key()), as: UTF8.self)
        }
    }

    static func key() throws -> SymmetricKey {
        lock.lock()
        defer { lock.unlock() }
        if let kept { return kept }
        var found: CFTypeRef?
        let read = SecItemCopyMatching(query.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 } as CFDictionary, &found)
        if read == errSecSuccess, let data = found as? Data, data.count == 32 {
            kept = SymmetricKey(data: data)
            return kept!
        }
        guard read == errSecItemNotFound else { throw HostError("The Keychain is not available (\(read))") }
        let fresh = Crypto.random(32)
        let added = SecItemAdd(query.merging([kSecValueData: fresh, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
        guard added == errSecSuccess else { throw HostError("The Keychain is not available (\(added))") }
        kept = SymmetricKey(data: fresh)
        return kept!
    }
}
