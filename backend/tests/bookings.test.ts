import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { AppInstance, createApp } from '../src/app';
import { cleanupTempDb, createTempDbPath } from './helpers/testDb';

function futureIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}

function pastIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('Bookings API (/api/events/:id/book & /api/bookings)', () => {
  let dbPath: string;
  let instance: AppInstance;
  let adminToken: string;
  let aliceToken: string;
  let bobToken: string;
  let upcomingEventId: number;

  beforeEach(async () => {
    dbPath = createTempDbPath('bookings-test');
    instance = createApp({
      dbPath,
      jwtSecret: 'test-jwt-secret-key-for-tdd',
      adminEmail: 'admin@eventbook.com',
      adminPassword: 'Admin@1234',
    });

    const adminLogin = await request(instance.app)
      .post('/api/auth/login')
      .send({ email: 'admin@eventbook.com', password: 'Admin@1234' });
    adminToken = adminLogin.body.token;

    const aliceReg = await request(instance.app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'Password123!' });
    aliceToken = aliceReg.body.token;

    const bobReg = await request(instance.app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'Password123!' });
    bobToken = bobReg.body.token;

    const created = await request(instance.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'BOOK-01',
        name: 'Symphony Gala',
        venue: 'City Opera House',
        category: 'concert',
        dateTime: futureIso(10),
        ticketPrice: 45.5,
        seatsAvailable: 10,
      });
    upcomingEventId = created.body.event.id;
  });

  afterEach(() => {
    instance.close();
    cleanupTempDb(dbPath);
  });

  describe('POST /api/events/:id/book', () => {
    it('books tickets, computes totalPrice at booking time, and decrements seatsAvailable', async () => {
      const res = await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        eventId: upcomingEventId,
        tickets: 2,
        totalPrice: 91,
        status: 'confirmed',
      });
      expect(res.body.booking.bookedAt).toBeTypeOf('string');

      // Verify seatsAvailable decreased by 2 (10 -> 8)
      const eventsRes = await request(instance.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${aliceToken}`);
      const evt = eventsRes.body.events.find((e: { id: number }) => e.id === upcomingEventId);
      expect(evt.seatsAvailable).toBe(8);

      // Update ticketPrice later and confirm existing booking keeps original totalPrice
      await request(instance.app)
        .put(`/api/events/${upcomingEventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 100 })
        .expect(200);

      const myBookings = await request(instance.app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(myBookings.body.bookings[0].totalPrice).toBe(91);
    });

    it('rejects invalid ticket counts without changing seatsAvailable', async () => {
      for (const badPayload of [{ tickets: 0 }, { tickets: -2 }, { tickets: 1.5 }, { tickets: '2' }, {}]) {
        const res = await request(instance.app)
          .post(`/api/events/${upcomingEventId}/book`)
          .set('Authorization', `Bearer ${aliceToken}`)
          .send(badPayload);
        expect(res.status).toBe(400);
      }

      const eventsRes = await request(instance.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(eventsRes.body.events[0].seatsAvailable).toBe(10);
    });

    it('rejects booking when requested tickets exceed seatsAvailable and preserves seats', async () => {
      const res = await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 11 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/seats/i);

      const eventsRes = await request(instance.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(eventsRes.body.events[0].seatsAvailable).toBe(10);
    });

    it('rejects booking for a past event', async () => {
      const pastEvt = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'PAST-BOOK',
          name: 'Yesterday Show',
          venue: 'Old Hall',
          category: 'theatre',
          dateTime: pastIso(1),
          ticketPrice: 25,
          seatsAvailable: 20,
        });

      const res = await request(instance.app)
        .post(`/api/events/${pastEvt.body.event.id}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 1 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/past/i);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the authenticated user bookings with event metadata', async () => {
      await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 3 })
        .expect(201);

      await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${bobToken}`)
        .send({ tickets: 2 })
        .expect(201);

      const aliceRes = await request(instance.app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${aliceToken}`);

      expect(aliceRes.status).toBe(200);
      expect(aliceRes.body.bookings).toHaveLength(1);
      expect(aliceRes.body.bookings[0]).toMatchObject({
        tickets: 3,
        totalPrice: 136.5,
        status: 'confirmed',
        eventCode: 'BOOK-01',
        eventName: 'Symphony Gala',
        venue: 'City Opera House',
      });
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels a booking, restores seatsAvailable, and prevents double cancellation', async () => {
      const bookRes = await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 4 })
        .expect(201);

      const bookingId = bookRes.body.booking.id;

      const cancelRes = await request(instance.app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${aliceToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.status).toBe('cancelled');

      // Seats restored (10 - 4 + 4 = 10)
      const eventsRes = await request(instance.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(eventsRes.body.events[0].seatsAvailable).toBe(10);

      // Cannot cancel twice
      const secondCancel = await request(instance.app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(secondCancel.status).toBe(400);
      expect(secondCancel.body.error).toMatch(/already cancelled/i);

      // Seats remain 10
      const eventsAfter = await request(instance.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(eventsAfter.body.events[0].seatsAvailable).toBe(10);
    });

    it('forbids another user (including admin) from cancelling someone else booking', async () => {
      const bookRes = await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 2 })
        .expect(201);

      const bookingId = bookRes.body.booking.id;

      const bobCancel = await request(instance.app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobCancel.status).toBe(403);

      const adminCancel = await request(instance.app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminCancel.status).toBe(403);
    });

    it('rejects cancellation after the event has already started', async () => {
      const bookRes = await request(instance.app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 2 })
        .expect(201);

      // Move event dateTime into the past
      await request(instance.app)
        .put(`/api/events/${upcomingEventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ dateTime: pastIso(1) })
        .expect(200);

      const cancelRes = await request(instance.app)
        .post(`/api/bookings/${bookRes.body.booking.id}/cancel`)
        .set('Authorization', `Bearer ${aliceToken}`);

      expect(cancelRes.status).toBe(400);
      expect(cancelRes.body.error).toMatch(/started|past/i);
    });
  });
});
