import { EventSearchFilters, IEventRepository } from '../repositories/eventRepository';
import { EventRecord } from '../types';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors';
import {
  assertNonEmptyString,
  assertNonNegativeInteger,
  assertNonNegativeNumber,
  assertPositiveInteger,
  validateIsoDateTime,
} from '../utils/validators';

export interface CreateEventInput {
  eventCode: unknown;
  name: unknown;
  venue: unknown;
  category: unknown;
  dateTime: unknown;
  ticketPrice: unknown;
  seatsAvailable: unknown;
}

export interface UpdateEventInput {
  eventCode?: unknown;
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  dateTime?: unknown;
  ticketPrice?: unknown;
  seatsAvailable?: unknown;
}

export interface SearchEventQuery {
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
  includePast?: unknown;
}

export class EventService {
  constructor(private readonly eventRepository: IEventRepository) {}

  public listUpcoming(includePast = false): EventRecord[] {
    return this.eventRepository.findUpcoming(new Date().toISOString(), includePast);
  }

  public searchEvents(query: SearchEventQuery): EventRecord[] {
    const filters: EventSearchFilters = {
      nowIso: new Date().toISOString(),
      includePast: query.includePast === 'true' || query.includePast === true,
    };

    if (typeof query.name === 'string' && query.name.trim()) {
      filters.name = query.name.trim();
    }
    if (typeof query.venue === 'string' && query.venue.trim()) {
      filters.venue = query.venue.trim();
    }
    if (typeof query.category === 'string' && query.category.trim()) {
      filters.category = query.category.trim();
    }
    if (typeof query.startDate === 'string' && query.startDate.trim()) {
      filters.startDate = validateIsoDateTime(query.startDate, 'startDate');
    }
    if (typeof query.endDate === 'string' && query.endDate.trim()) {
      const rawEnd = query.endDate.trim();
      const normalizedEnd = /^\d{4}-\d{2}-\d{2}$/.test(rawEnd)
        ? `${rawEnd}T23:59:59.999Z`
        : rawEnd;
      filters.endDate = validateIsoDateTime(normalizedEnd, 'endDate');
    }
    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      throw new ValidationError('startDate must be before or equal to endDate');
    }

    if (query.minPrice !== undefined && query.minPrice !== '') {
      const parsedMin = Number(query.minPrice);
      filters.minPrice = assertNonNegativeNumber(parsedMin, 'minPrice');
    }
    if (query.maxPrice !== undefined && query.maxPrice !== '') {
      const parsedMax = Number(query.maxPrice);
      filters.maxPrice = assertNonNegativeNumber(parsedMax, 'maxPrice');
    }
    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice > filters.maxPrice
    ) {
      throw new ValidationError('minPrice cannot exceed maxPrice');
    }

    return this.eventRepository.search(filters);
  }

  public createEvent(input: CreateEventInput): EventRecord {
    const eventCode = assertNonEmptyString(input.eventCode, 'eventCode');
    const name = assertNonEmptyString(input.name, 'name');
    const venue = assertNonEmptyString(input.venue, 'venue');
    const category = assertNonEmptyString(input.category, 'category').toLowerCase();
    const dateTime = validateIsoDateTime(input.dateTime, 'dateTime');
    const ticketPrice = assertNonNegativeNumber(input.ticketPrice, 'ticketPrice');
    const seatsAvailable = assertNonNegativeInteger(input.seatsAvailable, 'seatsAvailable');

    const duplicate = this.eventRepository.findByEventCode(eventCode);
    if (duplicate) {
      throw new ConflictError(`An event with event code "${eventCode}" already exists`);
    }

    const now = new Date().toISOString();
    return this.eventRepository.create({
      eventCode,
      name,
      venue,
      category,
      dateTime,
      ticketPrice,
      seatsAvailable,
      createdAt: now,
      updatedAt: now,
    });
  }

  public updateEvent(id: number, input: UpdateEventInput): EventRecord {
    const existing = this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const eventCode =
      input.eventCode !== undefined
        ? assertNonEmptyString(input.eventCode, 'eventCode')
        : existing.eventCode;
    const name =
      input.name !== undefined ? assertNonEmptyString(input.name, 'name') : existing.name;
    const venue =
      input.venue !== undefined ? assertNonEmptyString(input.venue, 'venue') : existing.venue;
    const category =
      input.category !== undefined
        ? assertNonEmptyString(input.category, 'category').toLowerCase()
        : existing.category;
    const dateTime =
      input.dateTime !== undefined
        ? validateIsoDateTime(input.dateTime, 'dateTime')
        : existing.dateTime;
    const ticketPrice =
      input.ticketPrice !== undefined
        ? assertNonNegativeNumber(input.ticketPrice, 'ticketPrice')
        : existing.ticketPrice;
    const seatsAvailable =
      input.seatsAvailable !== undefined
        ? assertNonNegativeInteger(input.seatsAvailable, 'seatsAvailable')
        : existing.seatsAvailable;

    const codeOwner = this.eventRepository.findByEventCode(eventCode);
    if (codeOwner && codeOwner.id !== id) {
      throw new ConflictError(`An event with event code "${eventCode}" already exists`);
    }

    const updated = this.eventRepository.update(id, {
      eventCode,
      name,
      venue,
      category,
      dateTime,
      ticketPrice,
      seatsAvailable,
      updatedAt: new Date().toISOString(),
    });

    if (!updated) {
      throw new NotFoundError('Event not found');
    }
    return updated;
  }

  public deleteEvent(id: number): void {
    const deleted = this.eventRepository.delete(id);
    if (!deleted) {
      throw new NotFoundError('Event not found');
    }
  }

  public addSeats(id: number, seatsInput: unknown): EventRecord {
    const seats = assertPositiveInteger(seatsInput, 'seats');
    const existing = this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const updated = this.eventRepository.adjustSeats(id, seats, new Date().toISOString());
    if (!updated) {
      throw new NotFoundError('Event not found');
    }
    return updated;
  }
}
