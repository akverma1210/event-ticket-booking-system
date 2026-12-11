import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { AppInstance, createApp } from '../src/app';
import { cleanupTempDb, createTempDbPath } from './helpers/testDb';

describe('SPA Static Hosting & API 404 Handling', () => {
  let dbPath: string;
  let staticDir: string;
  let instance: AppInstance;

  beforeEach(() => {
    dbPath = createTempDbPath('spa-test');
    staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stagepass-static-'));
    fs.writeFileSync(
      path.join(staticDir, 'index.html'),
      '<!doctype html><html><body><div id="root">StagePass</div></body></html>'
    );

    instance = createApp({
      dbPath,
      jwtSecret: 'test-jwt-secret-key-for-tdd',
      staticDir,
    });
  });

  afterEach(() => {
    instance.close();
    cleanupTempDb(dbPath);
    fs.rmSync(staticDir, { recursive: true, force: true });
  });

  it('returns JSON 404 for unknown /api routes', async () => {
    const res = await request(instance.app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });

  it('serves index.html for root and client-side SPA routes', async () => {
    const rootRes = await request(instance.app).get('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.text).toContain('StagePass');

    const deepRes = await request(instance.app).get('/bookings');
    expect(deepRes.status).toBe(200);
    expect(deepRes.text).toContain('StagePass');
  });
});
