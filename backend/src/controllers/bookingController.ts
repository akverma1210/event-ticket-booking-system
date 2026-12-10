import { NextFunction, Response } from 'express';
import { BookingService } from '../services/bookingService';
import { AuthenticatedRequest } from '../types';
import { UnauthorizedError, ValidationError } from '../utils/errors';

function parsePositiveId(rawId: string | string[], label: string): number {
  const value = Array.isArray(rawId) ? rawId[0] : rawId;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ValidationError(`Invalid ${label}`);
  }
  return parsed;
}

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  public book = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const eventId = parsePositiveId(req.params.id, 'event ID');
      const booking = this.bookingService.bookTickets(req.user.userId, eventId, req.body?.tickets);
      res.status(201).json({ booking });
    } catch (error) {
      next(error);
    }
  };

  public myBookings = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const bookings = this.bookingService.getUserBookings(req.user.userId);
      res.status(200).json({ bookings });
    } catch (error) {
      next(error);
    }
  };

  public cancel = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const bookingId = parsePositiveId(req.params.id, 'booking ID');
      const booking = this.bookingService.cancelBooking(req.user.userId, bookingId);
      res.status(200).json({ booking });
    } catch (error) {
      next(error);
    }
  };
}
