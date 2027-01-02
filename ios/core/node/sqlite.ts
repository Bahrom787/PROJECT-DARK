/** node:sqlite over the system's own SQLite (ios/Aether/Core/Database.swift). */
import { host } from '../host';

export type SQLInputValue = string | number | bigint | null | Uint8Array;

class Statement {
  constructor(
    private readonly db: number,
    private readonly sql: string,
  ) {}
  private run_(params: SQLInputValue[]) {
    return host.sync<{ rows: Record<string, unknown>[]; changes: number; lastInsertRowid: number }>('sql.run', { db: this.db, sql: this.sql, params: params.map((p) => (typeof p === 'bigint' ? Number(p) : p)) });
  }
  all(...params: SQLInputValue[]): Record<string, unknown>[] {
    return this.run_(params).rows;
  }
  get(...params: SQLInputValue[]): Record<string, unknown> | undefined {
    return this.run_(params).rows[0];
  }
  run(...params: SQLInputValue[]): { changes: number; lastInsertRowid: number } {
    const { changes, lastInsertRowid } = this.run_(params);
    return { changes, lastInsertRowid };
  }
}

export class DatabaseSync {
  private readonly db: number;
  constructor(path: string) {
    this.db = host.sync<number>('sql.open', { path });
    // Apple's SQLite renames tables the old way, which leaves references to the former name: after
    // the upgrade of the database no visit could be written. Node's SQLite has this off.
    this.exec('PRAGMA legacy_alter_table = OFF');
  }
  exec(sql: string): void {
    host.sync<void>('sql.exec', { db: this.db, sql });
  }
  prepare(sql: string): Statement {
    return new Statement(this.db, sql);
  }
  close(): void {
    host.sync<void>('sql.close', { db: this.db });
  }
}
