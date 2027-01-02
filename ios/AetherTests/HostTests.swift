import XCTest
@testable import Aether

/// The Swift side by itself, against published values and real files.
final class HostTests: XCTestCase {
    /// RFC 7914, section 12. The desktop's sync files are locked with this function.
    func testScryptGivesThePublishedKeys() throws {
        let first = try Crypto.scrypt(password: Data(), salt: Data(), n: 16, r: 1, p: 1, length: 64)
        XCTAssertEqual(hex(first), "77d6576238657b203b19ca42c18a0497f16b4844e3074ae8dfdffa3fede21442fcd0069ded0948f8326a753a0fc81f17e8d3e0fb2e0d3628cf35e20c38d18906")
        let second = try Crypto.scrypt(password: Data("password".utf8), salt: Data("NaCl".utf8), n: 1024, r: 8, p: 16, length: 64)
        XCTAssertEqual(hex(second), "fdbabe1c9d3472007856e7190d01e9fe7c6ad7cbc8237830e77376634b3731622eaf30d92e22a3886ff109279d9830dac727afb94a83ee6d8360cbdfa2cc0640")
    }

    func testTheDeviceKeyStaysTheSame() throws {
        XCTAssertEqual(try DeviceKey.key().withUnsafeBytes { Data($0) }, try DeviceKey.key().withUnsafeBytes { Data($0) })
    }

    func testPathsCannotLeaveTheApp() {
        for path in ["/data/../../x", "/etc/passwd", "data/x", "/", "/folders/none/x", "/data/a\0b"] {
            XCTAssertThrowsError(try Files.shared.url(path), path)
        }
        XCTAssertNoThrow(try Files.shared.url("/documents/Downloads/a b.pdf"))
    }

    func testHomeNetworkAddresses() {
        for host in ["192.168.1.5", "10.0.0.2", "172.20.1.1", "mac.local", "server"] { XCTAssertTrue(Network.isHome(host), host) }
        for host in ["example.com", "8.8.8.8", "172.40.1.1", "192.169.1.1"] { XCTAssertFalse(Network.isHome(host), host) }
    }

    func testColours() {
        var (r, g, b, a) = (CGFloat(0), CGFloat(0), CGFloat(0), CGFloat(0))
        UIColor(hex: "#3366ff80")?.getRed(&r, green: &g, blue: &b, alpha: &a)
        XCTAssertEqual([r, g, b, a].map { Int(($0 * 255).rounded()) }, [0x33, 0x66, 0xff, 0x80])
        XCTAssertNil(UIColor(hex: "red"))
    }

    private func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }
}
