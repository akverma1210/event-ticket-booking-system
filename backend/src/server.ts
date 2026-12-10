import 'dotenv/config';
import { createApp } from './app';
import { seedSampleEventsIfEmpty } from './db/seedEvents';

const port = Number(process.env.PORT ?? 5001);
const instance = createApp();

if (process.env.SEED_SAMPLE_EVENTS !== 'false') {
  seedSampleEventsIfEmpty(instance.database);
}

const server = instance.app.listen(port, () => {
  console.log(`Event Ticket Booking API running on http://localhost:${port}`);
});

function shutdown(): void {
  server.close(() => {
    instance.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
