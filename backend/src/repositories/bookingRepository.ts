import { DatabaseSync } from 'node:sqlite';
import { BookingRecord, BookingStatus, BookingWithEvent } from '../types';

export interface CreateBookingData {
  userId: number;
  eventId: number;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
  status: BookingStatus;
}

export interface IBookingRepository {
  findById(id: number): BookingRecord | undefined;
  findByUserIdWithEvents(userId: number): BookingWithEvent[];
  create(data: CreateBookingData): BookingRecord;
  markCancelled(id: number): BookingRecord | undefined;
}

export class SqliteBookingRepository implements IBookingRepository {
  constructor(private readonly db: DatabaseSync) {}

  private mapRow(row: Record<string, unknown>): BookingRecord {
    return {
      id: Number(row.id),
      userId: Number(row.user_id),
      eventId: Number(row.event_id),
      tickets: Number(row.tickets),
      totalPrice: Number(row.total_price),
      bookedAt: String(row.booked_at),
      status: row.status as BookingStatus,
    };
  }

  public findById(id: number): BookingRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT id, user_id, event_id, tickets, total_price, booked_at, status
         FROM bookings WHERE id = ?`
      )
      .get(id);
    return row ? this.mapRow(row) : undefined;
  }

  public findByUserIdWithEvents(userId: number): BookingWithEvent[] {
    const rows = this.db
      .prepare(
        `SELECT
           b.id, b.user_id, b.event_id, b.tickets, b.total_price, b.booked_at, b.status,
           e.event_code, e.name AS event_name, e.venue, e.category, e.date_time AS event_date_time, e.ticket_price
         FROM bookings b
         INNER JOIN events e ON e.id = b.event_id
         WHERE b.user_id = ?
         ORDER BY b.booked_at DESC, b.id DESC`
      )
      .all(userId);

    return rows.map((row) => ({
      ...this.mapRow(row),
      eventCode: String(row.event_code),
      eventName: String(row.event_name),
      venue: String(row.venue),
      category: String(row.category),
      eventDateTime: String(row.event_date_time),
      ticketPrice: Number(row.ticket_price),
    }));
  }

  public create(data: CreateBookingData): BookingRecord {
    const result = this.db
      .prepare(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price, booked_at, status)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(data.userId, data.eventId, data.tickets, data.totalPrice, data.bookedAt, data.status);

    return {
      id: Number(result.lastInsertRowid),
      ...data,
    };
  }

  public markCancelled(id: number): BookingRecord | undefined {
    const result = this.db
      .prepare(`UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'confirmed'`)
      .run(id);

    if (Number(result.changes) === 0) {
      return undefined;
    }
    return this.findById(id);
  }
}
