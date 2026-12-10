import { RequestHandler, Router } from 'express';
import { BookingController } from '../controllers/bookingController';
import { EventController } from '../controllers/eventController';

export function createEventRouter(
  controller: EventController,
  bookingController: BookingController,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler
): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/', controller.list);
  router.get('/search', controller.search);
  router.post('/', requireAdmin, controller.create);
  router.put('/:id', requireAdmin, controller.update);
  router.delete('/:id', requireAdmin, controller.remove);
  router.post('/:id/add-seats', requireAdmin, controller.addSeats);
  router.post('/:id/book', bookingController.book);

  return router;
}
