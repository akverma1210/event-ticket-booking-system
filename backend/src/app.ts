import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { AuthController } from './controllers/authController';
import { BookingController } from './controllers/bookingController';
import { EventController } from './controllers/eventController';
import { AppDatabase } from './db/database';
import { createAuthenticateMiddleware, requireAdmin } from './middleware/authMiddleware';
import { errorHandler } from './middleware/errorHandler';
import { SqliteBookingRepository } from './repositories/bookingRepository';
import { SqliteEventRepository } from './repositories/eventRepository';
import { SqliteUserRepository } from './repositories/userRepository';
import { createAuthRouter } from './routes/authRoutes';
import { createBookingRouter } from './routes/bookingRoutes';
import { createEventRouter } from './routes/eventRoutes';
import { AuthService } from './services/authService';
import { BookingService } from './services/bookingService';
import { EventService } from './services/eventService';
import { AppConfig } from './types';

export interface AppInstance {
  app: Express;
  database: AppDatabase;
  close: () => void;
}

export function createApp(config: AppConfig = {}): AppInstance {
  const dbPath =
    config.dbPath ??
    process.env.DB_PATH ??
    path.resolve(process.cwd(), 'data', 'events.db');

  const jwtSecret =
    config.jwtSecret ?? process.env.JWT_SECRET ?? 'dev-event-booking-secret-change-in-prod';
  const jwtExpiresIn = config.jwtExpiresIn ?? process.env.JWT_EXPIRES_IN ?? '24h';
  const adminSecret = config.adminSecret ?? process.env.ADMIN_SECRET;

  const database = new AppDatabase(dbPath);
  const userRepository = new SqliteUserRepository(database.db);
  const eventRepository = new SqliteEventRepository(database.db);
  const bookingRepository = new SqliteBookingRepository(database.db);
  const authService = new AuthService(userRepository, {
    jwtSecret,
    jwtExpiresIn,
    adminSecret,
  });
  const eventService = new EventService(eventRepository);
  const bookingService = new BookingService(database, bookingRepository, eventRepository);

  if (config.seedAdmin !== false) {
    const adminEmail = config.adminEmail ?? process.env.ADMIN_EMAIL ?? 'admin@eventbook.com';
    const adminPassword = config.adminPassword ?? process.env.ADMIN_PASSWORD ?? 'Admin@1234';
    const adminName = config.adminName ?? process.env.ADMIN_NAME ?? 'System Admin';
    authService.seedDefaultAdmin(adminName, adminEmail, adminPassword);
  }

  const authenticate = createAuthenticateMiddleware(authService);
  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);
  const bookingController = new BookingController(bookingService);

  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController));
  app.use(
    '/api/events',
    createEventRouter(eventController, bookingController, authenticate, requireAdmin)
  );
  app.use('/api/bookings', createBookingRouter(bookingController, authenticate));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  const resolvedStaticDir =
    config.staticDir ??
    process.env.STATIC_DIR ??
    path.resolve(__dirname, '..', '..', 'frontend', 'dist');

  if (resolvedStaticDir && fs.existsSync(path.join(resolvedStaticDir, 'index.html'))) {
    app.use(express.static(resolvedStaticDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(resolvedStaticDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  return {
    app,
    database,
    close: () => database.close(),
  };
}
