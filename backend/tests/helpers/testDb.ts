import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Creates a unique temporary file path for a file-backed SQLite test database.
 * Ensures every test suite uses persistent disk storage rather than :memory:.
 */
export function createTempDbPath(prefix = 'event-booking-test'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
  return path.join(dir, 'test.db');
}

/**
 * Removes the temporary SQLite database file and its enclosing directory.
 */
export function cleanupTempDb(dbPath: string): void {
  const dir = path.dirname(dbPath);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
