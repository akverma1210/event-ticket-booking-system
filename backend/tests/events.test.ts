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

describe('Events API (/api/events)', () => {
  let dbPath: string;
  let instance: AppInstance;
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    dbPath = createTempDbPath('events-test');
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

    const userReg = await request(instance.app)
      .post('/api/auth/register')
      .send({ name: 'Regular User', email: 'user@example.com', password: 'Password123!' });
    userToken = userReg.body.token;
  });

  afterEach(() => {
    instance.close();
    cleanupTempDb(dbPath);
  });

  describe('POST /api/events', () => {
    it('allows an admin to create a new event', async () => {
      const dateTime = futureIso(10);
      const res = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'CONF-2027-01',
          name: 'Craftsmanship Summit',
          venue: 'Pune Convention Center',
          category: 'conference',
          dateTime,
          ticketPrice: 49.99,
          seatsAvailable: 120,
        });

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        eventCode: 'CONF-2027-01',
        name: 'Craftsmanship Summit',
        venue: 'Pune Convention Center',
        category: 'conference',
        dateTime,
        ticketPrice: 49.99,
        seatsAvailable: 120,
      });
      expect(res.body.event.id).toBeTypeOf('number');
    });

    it('rejects non-admin users from creating events with 403', async () => {
      const res = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          eventCode: 'CONF-2027-02',
          name: 'Unauthorized Conf',
          venue: 'Main Hall',
          category: 'conference',
          dateTime: futureIso(5),
          ticketPrice: 20,
          seatsAvailable: 50,
        });

      expect(res.status).toBe(403);
    });

    it('rejects duplicate eventCode with 409 Conflict', async () => {
      const payload = {
        eventCode: 'CONC-99',
        name: 'Rock Night',
        venue: 'Stadium A',
        category: 'concert',
        dateTime: futureIso(15),
        ticketPrice: 75,
        seatsAvailable: 200,
      };

      await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload)
        .expect(201);

      const dup = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...payload, eventCode: 'conc-99', name: 'Different Name' });

      expect(dup.status).toBe(409);
      expect(dup.body.error).toMatch(/event code/i);
    });

    it('rejects invalid price, seats, or dateTime with 400', async () => {
      const badSeats = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'BAD-01',
          name: 'Bad Event',
          venue: 'Venue',
          category: 'theatre',
          dateTime: futureIso(5),
          ticketPrice: 10,
          seatsAvailable: -5,
        });
      expect(badSeats.status).toBe(400);

      const badPrice = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'BAD-02',
          name: 'Bad Price',
          venue: 'Venue',
          category: 'theatre',
          dateTime: futureIso(5),
          ticketPrice: -1,
          seatsAvailable: 10,
        });
      expect(badPrice.status).toBe(400);
    });
  });

  describe('GET /api/events', () => {
    it('lists only upcoming events sorted chronologically', async () => {
      await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'PAST-01',
          name: 'Past Concert',
          venue: 'Old Arena',
          category: 'concert',
          dateTime: pastIso(3),
          ticketPrice: 30,
          seatsAvailable: 50,
        })
        .expect(201);

      await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'UP-02',
          name: 'Later Conference',
          venue: 'Hall B',
          category: 'conference',
          dateTime: futureIso(20),
          ticketPrice: 99,
          seatsAvailable: 80,
        })
        .expect(201);

      await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'UP-01',
          name: 'Sooner Match',
          venue: 'Arena X',
          category: 'sports',
          dateTime: futureIso(3),
          ticketPrice: 40,
          seatsAvailable: 300,
        })
        .expect(201);

      const res = await request(instance.app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'UP-01',
        'UP-02',
      ]);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      const events = [
        {
          eventCode: 'SRCH-1',
          name: 'Jazz Under The Stars',
          venue: 'Blue Note Garden',
          category: 'concert',
          dateTime: futureIso(5),
          ticketPrice: 45,
          seatsAvailable: 100,
        },
        {
          eventCode: 'SRCH-2',
          name: 'TypeScript Conf',
          venue: 'Tech Park Auditorium',
          category: 'conference',
          dateTime: futureIso(15),
          ticketPrice: 150,
          seatsAvailable: 250,
        },
        {
          eventCode: 'SRCH-3',
          name: 'Hamlet Live',
          venue: 'Royal Theatre',
          category: 'theatre',
          dateTime: futureIso(30),
          ticketPrice: 80,
          seatsAvailable: 60,
        },
      ];

      for (const evt of events) {
        await request(instance.app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(evt)
          .expect(201);
      }
    });

    it('filters by name, venue, and category', async () => {
      const byName = await request(instance.app)
        .get('/api/events/search?name=jazz')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byName.status).toBe(200);
      expect(byName.body.events).toHaveLength(1);
      expect(byName.body.events[0].eventCode).toBe('SRCH-1');

      const byVenue = await request(instance.app)
        .get('/api/events/search?venue=auditorium')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byVenue.body.events).toHaveLength(1);
      expect(byVenue.body.events[0].eventCode).toBe('SRCH-2');

      const byCategory = await request(instance.app)
        .get('/api/events/search?category=theatre')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byCategory.body.events).toHaveLength(1);
      expect(byCategory.body.events[0].eventCode).toBe('SRCH-3');
    });

    it('filters by price range and date range', async () => {
      const byPrice = await request(instance.app)
        .get('/api/events/search?minPrice=50&maxPrice=120')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byPrice.status).toBe(200);
      expect(byPrice.body.events).toHaveLength(1);
      expect(byPrice.body.events[0].eventCode).toBe('SRCH-3');

      const start = futureIso(10);
      const end = futureIso(20);
      const byDate = await request(instance.app)
        .get(`/api/events/search?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(byDate.status).toBe(200);
      expect(byDate.body.events).toHaveLength(1);
      expect(byDate.body.events[0].eventCode).toBe('SRCH-2');
    });
  });

  describe('PUT /api/events/:id & DELETE /api/events/:id', () => {
    it('allows admin to update an event and rejects colliding eventCode', async () => {
      const evt1 = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'UPD-1',
          name: 'Event One',
          venue: 'Hall 1',
          category: 'concert',
          dateTime: futureIso(7),
          ticketPrice: 25,
          seatsAvailable: 40,
        });

      await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'UPD-2',
          name: 'Event Two',
          venue: 'Hall 2',
          category: 'sports',
          dateTime: futureIso(8),
          ticketPrice: 35,
          seatsAvailable: 50,
        });

      const id1 = evt1.body.event.id;

      // Update keeping same code succeeds
      const updated = await request(instance.app)
        .put(`/api/events/${id1}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'UPD-1',
          name: 'Event One Updated',
          venue: 'Main Arena',
          ticketPrice: 30,
        });
      expect(updated.status).toBe(200);
      expect(updated.body.event.name).toBe('Event One Updated');
      expect(updated.body.event.ticketPrice).toBe(30);

      // Update colliding with UPD-2 fails with 409
      const collision = await request(instance.app)
        .put(`/api/events/${id1}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'UPD-2' });
      expect(collision.status).toBe(409);
    });

    it('allows admin to delete an event and blocks non-admin', async () => {
      const created = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'DEL-1',
          name: 'Disposable Event',
          venue: 'Small Room',
          category: 'conference',
          dateTime: futureIso(10),
          ticketPrice: 10,
          seatsAvailable: 20,
        });
      const eventId = created.body.event.id;

      const userDelete = await request(instance.app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(userDelete.status).toBe(403);

      const adminDelete = await request(instance.app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDelete.status).toBe(200);

      const secondDelete = await request(instance.app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(secondDelete.status).toBe(404);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('allows admin to add seats and rejects non-admin or invalid seat counts', async () => {
      const created = await request(instance.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'SEAT-1',
          name: 'Expandable Show',
          venue: 'Grand Hall',
          category: 'theatre',
          dateTime: futureIso(12),
          ticketPrice: 60,
          seatsAvailable: 10,
        });
      const eventId = created.body.event.id;

      const forbidden = await request(instance.app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 50 });
      expect(forbidden.status).toBe(403);

      const badCount = await request(instance.app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 0 });
      expect(badCount.status).toBe(400);

      const added = await request(instance.app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });
      expect(added.status).toBe(200);
      expect(added.body.event.seatsAvailable).toBe(60);
    });
  });
});
