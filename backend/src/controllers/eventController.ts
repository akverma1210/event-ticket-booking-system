import { NextFunction, Request, Response } from 'express';
import { EventService } from '../services/eventService';
import { ValidationError } from '../utils/errors';

function parseEventId(rawId: string | string[]): number {
  const value = Array.isArray(rawId) ? rawId[0] : rawId;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ValidationError('Invalid event ID');
  }
  return parsed;
}

export class EventController {
  constructor(private readonly eventService: EventService) {}

  public list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const includePast = req.query.includePast === 'true';
      const events = this.eventService.listUpcoming(includePast);
      res.status(200).json({ events });
    } catch (error) {
      next(error);
    }
  };

  public search = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const events = this.eventService.searchEvents({
        name: req.query.name,
        venue: req.query.venue,
        category: req.query.category,
        startDate: req.query.startDate ?? req.query.from,
        endDate: req.query.endDate ?? req.query.to,
        minPrice: req.query.minPrice,
        maxPrice: req.query.maxPrice,
        includePast: req.query.includePast,
      });
      res.status(200).json({ events });
    } catch (error) {
      next(error);
    }
  };

  public create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const event = this.eventService.createEvent(req.body ?? {});
      res.status(201).json({ event });
    } catch (error) {
      next(error);
    }
  };

  public update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = parseEventId(req.params.id);
      const event = this.eventService.updateEvent(id, req.body ?? {});
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  };

  public remove = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = parseEventId(req.params.id);
      this.eventService.deleteEvent(id);
      res.status(200).json({ message: 'Event deleted successfully' });
    } catch (error) {
      next(error);
    }
  };

  public addSeats = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = parseEventId(req.params.id);
      const event = this.eventService.addSeats(id, req.body?.seats);
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  };
}
