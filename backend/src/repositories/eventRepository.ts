import { DatabaseSync } from 'node:sqlite';
import { EventRecord } from '../types';

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
  updatedAt: string;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
  includePast?: boolean;
  nowIso: string;
}

export interface IEventRepository {
  findById(id: number): EventRecord | undefined;
  findByEventCode(eventCode: string): EventRecord | undefined;
  findUpcoming(nowIso: string, includePast?: boolean): EventRecord[];
  search(filters: EventSearchFilters): EventRecord[];
  create(data: CreateEventData): EventRecord;
  update(id: number, data: UpdateEventData): EventRecord | undefined;
  delete(id: number): boolean;
  adjustSeats(id: number, delta: number, updatedAt: string): EventRecord | undefined;
}

export class SqliteEventRepository implements IEventRepository {
  constructor(private readonly db: DatabaseSync) {}

  private mapRow(row: Record<string, unknown>): EventRecord {
    return {
      id: Number(row.id),
      eventCode: String(row.event_code),
      name: String(row.name),
      venue: String(row.venue),
      category: String(row.category),
      dateTime: String(row.date_time),
      ticketPrice: Number(row.ticket_price),
      seatsAvailable: Number(row.seats_available),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  public findById(id: number): EventRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available, created_at, updated_at
         FROM events WHERE id = ?`
      )
      .get(id);
    return row ? this.mapRow(row) : undefined;
  }

  public findByEventCode(eventCode: string): EventRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available, created_at, updated_at
         FROM events WHERE LOWER(event_code) = LOWER(?)`
      )
      .get(eventCode.trim());
    return row ? this.mapRow(row) : undefined;
  }

  public findUpcoming(nowIso: string, includePast = false): EventRecord[] {
    const sql = includePast
      ? `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available, created_at, updated_at
         FROM events ORDER BY date_time ASC`
      : `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available, created_at, updated_at
         FROM events WHERE date_time > ? ORDER BY date_time ASC`;

    const rows = includePast ? this.db.prepare(sql).all() : this.db.prepare(sql).all(nowIso);
    return rows.map((row) => this.mapRow(row));
  }

  public search(filters: EventSearchFilters): EventRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (!filters.includePast) {
      clauses.push('date_time > ?');
      params.push(filters.nowIso);
    }
    if (filters.name) {
      clauses.push('LOWER(name) LIKE LOWER(?)');
      params.push(`%${filters.name}%`);
    }
    if (filters.venue) {
      clauses.push('LOWER(venue) LIKE LOWER(?)');
      params.push(`%${filters.venue}%`);
    }
    if (filters.category) {
      clauses.push('LOWER(category) = LOWER(?)');
      params.push(filters.category);
    }
    if (filters.startDate) {
      clauses.push('date_time >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      clauses.push('date_time <= ?');
      params.push(filters.endDate);
    }
    if (filters.minPrice !== undefined) {
      clauses.push('ticket_price >= ?');
      params.push(filters.minPrice);
    }
    if (filters.maxPrice !== undefined) {
      clauses.push('ticket_price <= ?');
      params.push(filters.maxPrice);
    }

    const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available, created_at, updated_at
         FROM events ${whereClause} ORDER BY date_time ASC`
      )
      .all(...params);

    return rows.map((row) => this.mapRow(row));
  }

  public create(data: CreateEventData): EventRecord {
    const result = this.db
      .prepare(
        `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, seats_available, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.eventCode,
        data.name,
        data.venue,
        data.category,
        data.dateTime,
        data.ticketPrice,
        data.seatsAvailable,
        data.createdAt,
        data.updatedAt
      );

    return {
      id: Number(result.lastInsertRowid),
      ...data,
    };
  }

  public update(id: number, data: UpdateEventData): EventRecord | undefined {
    const result = this.db
      .prepare(
        `UPDATE events
         SET event_code = ?, name = ?, venue = ?, category = ?, date_time = ?, ticket_price = ?, seats_available = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        data.eventCode,
        data.name,
        data.venue,
        data.category,
        data.dateTime,
        data.ticketPrice,
        data.seatsAvailable,
        data.updatedAt,
        id
      );

    if (Number(result.changes) === 0) {
      return undefined;
    }
    return this.findById(id);
  }

  public delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM events WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  public adjustSeats(id: number, delta: number, updatedAt: string): EventRecord | undefined {
    const result = this.db
      .prepare(
        `UPDATE events
         SET seats_available = seats_available + ?, updated_at = ?
         WHERE id = ? AND (seats_available + ?) >= 0`
      )
      .run(delta, updatedAt, id, delta);

    if (Number(result.changes) === 0) {
      return undefined;
    }
    return this.findById(id);
  }
}
