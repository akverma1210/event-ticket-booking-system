import { SqliteEventRepository } from '../repositories/eventRepository';
import { EventService } from '../services/eventService';
import { AppDatabase } from './database';

function daysFromNowIso(days: number, hour = 19): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
}

/**
 * Seeds curated upcoming events on initial server boot when the events table is empty.
 */
export function seedSampleEventsIfEmpty(database: AppDatabase): void {
  const eventRepo = new SqliteEventRepository(database.db);
  const existing = eventRepo.findUpcoming(new Date(0).toISOString(), true);
  if (existing.length > 0) {
    return;
  }

  const eventService = new EventService(eventRepo);
  const sampleEvents = [
    {
      eventCode: 'CONF-2027-CRAFT',
      name: 'Software Craftsmanship & TDD Summit',
      venue: 'Conrad Convention Center, Pune',
      category: 'conference',
      dateTime: daysFromNowIso(7, 9),
      ticketPrice: 79.0,
      seatsAvailable: 140,
    },
    {
      eventCode: 'CONC-2027-NOVA',
      name: 'Midnight Resonance Tour',
      venue: 'Jio World Amphitheatre, Mumbai',
      category: 'concert',
      dateTime: daysFromNowIso(12, 19),
      ticketPrice: 65.0,
      seatsAvailable: 250,
    },
    {
      eventCode: 'SPRT-2027-DERBY',
      name: 'Premier T20 Floodlight Clash',
      venue: 'Narendra Modi Stadium, Ahmedabad',
      category: 'sports',
      dateTime: daysFromNowIso(18, 18),
      ticketPrice: 45.0,
      seatsAvailable: 400,
    },
    {
      eventCode: 'THTR-2027-GLASS',
      name: 'The Glass Menagerie Revival',
      venue: 'Prithvi Cultural Theatre, Mumbai',
      category: 'theatre',
      dateTime: daysFromNowIso(24, 19),
      ticketPrice: 38.5,
      seatsAvailable: 80,
    },
    {
      eventCode: 'CONF-2027-AI',
      name: 'AI-Augmented Engineering Forum',
      venue: 'NIMHANS Convention Hall, Bengaluru',
      category: 'conference',
      dateTime: daysFromNowIso(32, 10),
      ticketPrice: 120.0,
      seatsAvailable: 12,
    },
  ];

  for (const evt of sampleEvents) {
    eventService.createEvent(evt);
  }
}
