import express, { NextFunction, Request, Response } from 'express';
import { HttpError, TripSyncService } from './application/TripSyncService.js';
import { verifySessionToken } from './infra/security/pinCrypto.js';
import { openSqliteDatabase } from './infra/sqlite/SqliteDatabase.js';
import { SqliteTripRepository } from './infra/sqlite/SqliteTripRepository.js';

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? './data/travelspend.db';
const APP_SECRET = process.env.APP_SECRET ?? 'dev-secret-change-in-production';

const db = openSqliteDatabase(DB_PATH);
const repo = new SqliteTripRepository(db);
const syncService = new TripSyncService(repo, APP_SECRET);

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'travelspend-api' });
});

app.post('/api/trips', (req, res, next) => {
  try {
    const result = syncService.publishTrip(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

app.get('/api/trips/code/:inviteCode', (req, res, next) => {
  try {
    const trip = syncService.lookupByInviteCode(req.params.inviteCode ?? '');
    res.json({ trip });
  } catch (err) {
    next(err);
  }
});

app.post('/api/trips/:tripId/auth', (req, res, next) => {
  try {
    const result = syncService.authenticateProfile({
      tripId: req.params.tripId ?? '',
      ...req.body,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/trips/:tripId/sync', (req, res, next) => {
  try {
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const claims = verifySessionToken(token, APP_SECRET);
    if (!claims || claims.tripId !== req.params.tripId) {
      throw new HttpError(401, 'Sessão inválida ou expirada.');
    }

    const trip = syncService.syncTrip({
      tripId: req.params.tripId ?? '',
      participants: Array.isArray(req.body?.participants) ? req.body.participants : [],
      expenses: Array.isArray(req.body?.expenses) ? req.body.expenses : [],
    });
    res.json({ trip });
  } catch (err) {
    next(err);
  }
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Erro interno do servidor.';
  res.status(400).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`TravelSpend API listening on port ${PORT}`);
});
