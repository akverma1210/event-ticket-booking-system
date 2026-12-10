import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const { DatabaseSync: NodeDatabaseSync } = process.getBuiltinModule('node:sqlite');

/**
 * Wrapper around Node's built-in file-backed SQLite DatabaseSync.
 * Enforces WAL journaling, foreign keys, and ACID transaction helpers.
 */
export class AppDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath === ':memory:') {
      throw new Error('In-memory SQLite database is not permitted; provide a file path.');
    }

    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new NodeDatabaseSync(dbPath, { enableForeignKeyConstraints: true });
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initializeSchema();
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        venue TEXT NOT NULL,
        category TEXT NOT NULL,
        date_time TEXT NOT NULL,
        ticket_price REAL NOT NULL CHECK (ticket_price >= 0),
        seats_available INTEGER NOT NULL CHECK (seats_available >= 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        tickets INTEGER NOT NULL CHECK (tickets >= 1),
        total_price REAL NOT NULL CHECK (total_price >= 0),
        booked_at TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled'))
      );

      CREATE INDEX IF NOT EXISTS idx_events_date_time ON events(date_time);
      CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
      CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
      CREATE INDEX IF NOT EXISTS idx_bookings_event_id ON bookings(event_id);
    `);
  }

  /**
   * Runs a synchronous callback inside an IMMEDIATE SQLite transaction.
   * Automatically rolls back if any error is thrown.
   */
  public transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }
  }

  public close(): void {
    this.db.close();
  }
}
