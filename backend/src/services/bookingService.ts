import { AppDatabase } from '../db/database';
import { IBookingRepository } from '../repositories/bookingRepository';
import { IEventRepository } from '../repositories/eventRepository';
import { BookingRecord, BookingWithEvent } from '../types';
import { ForbiddenError, NotFoundError, ValidationError } from '../utils/errors';
import { assertPositiveInteger } from '../utils/validators';

export class BookingService {
  constructor(
    private readonly database: AppDatabase,
    private readonly bookingRepository: IBookingRepository,
    private readonly eventRepository: IEventRepository
  ) {}

  public bookTickets(userId: number, eventId: number, ticketsInput: unknown): BookingRecord {
    const tickets = assertPositiveInteger(ticketsInput, 'tickets');

    return this.database.transaction(() => {
      const event = this.eventRepository.findById(eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }

      const now = new Date();
      if (new Date(event.dateTime) <= now) {
        throw new ValidationError('Cannot book tickets for a past event');
      }

      if (tickets > event.seatsAvailable) {
        throw new ValidationError(
          `Not enough seats available. Requested ${tickets}, but only ${event.seatsAvailable} remaining.`
        );
      }

      const nowIso = now.toISOString();
      const updatedEvent = this.eventRepository.adjustSeats(eventId, -tickets, nowIso);
      if (!updatedEvent) {
        throw new ValidationError('Unable to reserve requested seats');
      }

      const totalPrice = Number((event.ticketPrice * tickets).toFixed(2));
      return this.bookingRepository.create({
        userId,
        eventId,
        tickets,
        totalPrice,
        bookedAt: nowIso,
        status: 'confirmed',
      });
    });
  }

  public getUserBookings(userId: number): BookingWithEvent[] {
    return this.bookingRepository.findByUserIdWithEvents(userId);
  }

  public cancelBooking(userId: number, bookingId: number): BookingRecord {
    return this.database.transaction(() => {
      const booking = this.bookingRepository.findById(bookingId);
      if (!booking) {
        throw new NotFoundError('Booking not found');
      }

      if (booking.userId !== userId) {
        throw new ForbiddenError('Only the user who made this booking can cancel it');
      }

      if (booking.status === 'cancelled') {
        throw new ValidationError('Booking is already cancelled');
      }

      const event = this.eventRepository.findById(booking.eventId);
      if (!event) {
        throw new NotFoundError('Associated event not found');
      }

      const now = new Date();
      if (new Date(event.dateTime) <= now) {
        throw new ValidationError('Cannot cancel a booking after the event has started');
      }

      const cancelled = this.bookingRepository.markCancelled(bookingId);
      if (!cancelled) {
        throw new ValidationError('Booking could not be cancelled');
      }

      this.eventRepository.adjustSeats(event.id, booking.tickets, now.toISOString());
      return cancelled;
    });
  }
}
