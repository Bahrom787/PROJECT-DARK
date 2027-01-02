import Foundation
import SQLite3

/// node:sqlite for the logic, over the system's SQLite. Used on the logic's thread only.
final class Databases {
    private var open: [Int: OpaquePointer] = [:]
    private var prepared: [Int: [String: OpaquePointer]] = [:]
    private var next = 1
    private let files: Files
    /// SQLite copies what it is given.
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    init(files: Files) { self.files = files }

    func install(on core: CoreRuntime) {
        core.answer("sql.open") { [self] args in
            let url = try files.url(args.string("path"))
            var db: OpaquePointer?
            guard sqlite3_open_v2(url.path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil) == SQLITE_OK, let db else {
                let message = db.map { String(cString: sqlite3_errmsg($0)) } ?? "out of memory"
                sqlite3_close(db)
                throw HostError(message, code: "ERR_SQLITE_ERROR")
            }
            sqlite3_busy_timeout(db, 5000)
            defer { next += 1 }
            open[next] = db
            return next
        }
        core.answer("sql.exec") { [self] args in
            let db = try database(args)
            guard sqlite3_exec(db, args.string("sql"), nil, nil, nil) == SQLITE_OK else { throw error(db) }
            return nil
        }
        core.answer("sql.close") { [self] args in
            let id = args.int("db")
            prepared.removeValue(forKey: id)?.values.forEach { sqlite3_finalize($0) }
            if let db = open.removeValue(forKey: id) { sqlite3_close_v2(db) }
            return nil
        }
        core.answer("sql.run") { [self] args in try run(args) }
    }

    private func database(_ args: Args) throws -> OpaquePointer {
        guard let db = open[args.int("db")] else { throw HostError("The database is closed", code: "ERR_INVALID_STATE") }
        return db
    }

    private func error(_ db: OpaquePointer) -> HostError { HostError(String(cString: sqlite3_errmsg(db)), code: "ERR_SQLITE_ERROR") }

    private func run(_ args: Args) throws -> Any? {
        let db = try database(args)
        let id = args.int("db")
        let sql = args.string("sql")
        var statement = prepared[id]?[sql]
        if statement == nil {
            guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK else { throw error(db) }
            // Queries repeat; a few with lists in them are all different.
            if (prepared[id]?.count ?? 0) < 120 { prepared[id, default: [:]][sql] = statement }
        }
        guard let statement else { throw HostError("An empty statement", code: "ERR_SQLITE_ERROR") }
        defer {
            sqlite3_reset(statement)
            sqlite3_clear_bindings(statement)
            if prepared[id]?[sql] == nil { sqlite3_finalize(statement) }
        }
        for (i, value) in (args["params"] as? [Any] ?? []).enumerated() {
            let at = Int32(i + 1)
            let status: Int32
            switch value {
            case is NSNull: status = sqlite3_bind_null(statement, at)
            case let text as String: status = sqlite3_bind_text(statement, at, text, Int32(text.utf8.count), Self.transient)
            case let number as NSNumber:
                status = CFNumberIsFloatType(number) && number.doubleValue != number.doubleValue.rounded() ? sqlite3_bind_double(statement, at, number.doubleValue) : sqlite3_bind_int64(statement, at, number.int64Value)
            default: throw HostError("A value the database cannot keep", code: "ERR_INVALID_ARG_TYPE")
            }
            guard status == SQLITE_OK else { throw error(db) }
        }
        var rows: [Args] = []
        while true {
            switch sqlite3_step(statement) {
            case SQLITE_ROW: rows.append(row(statement))
            case SQLITE_DONE: return ["rows": rows, "changes": Int(sqlite3_changes(db)), "lastInsertRowid": sqlite3_last_insert_rowid(db)]
            default: throw error(db)
            }
        }
    }

    private func row(_ statement: OpaquePointer) -> Args {
        var out: Args = [:]
        for i in 0..<sqlite3_column_count(statement) {
            let name = String(cString: sqlite3_column_name(statement, i))
            switch sqlite3_column_type(statement, i) {
            case SQLITE_INTEGER: out[name] = sqlite3_column_int64(statement, i)
            case SQLITE_FLOAT: out[name] = sqlite3_column_double(statement, i)
            case SQLITE_TEXT:
                let length = Int(sqlite3_column_bytes(statement, i))
                out[name] = sqlite3_column_text(statement, i).map { String(decoding: UnsafeBufferPointer(start: $0, count: length), as: UTF8.self) } ?? ""
            default: out[name] = NSNull()
            }
        }
        return out
    }
}
