import express, { NextFunction, Request, Response } from 'express';
import { HttpError, TripSyncService } from './application/TripSyncService.js';
import { UserClaims, verifyUserToken } from './infra/security/pinCrypto.js';
import { openSqliteDatabase } from './infra/sqlite/SqliteDatabase.js';
import { SqliteTripRepository } from './infra/sqlite/SqliteTripRepository.js';

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? './data/pocket-travel.db';
const APP_SECRET = process.env.APP_SECRET ?? 'dev-secret-change-in-production';

const db = openSqliteDatabase(DB_PATH);
const repo = new SqliteTripRepository(db);
const syncService = new TripSyncService(repo, APP_SECRET);

const app = express();
app.use(express.json({ limit: '2mb' }));

function requireUser(req: Request): UserClaims {
  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const claims = verifyUserToken(token, APP_SECRET);
  if (!claims) {
    throw new HttpError(401, 'Sessão inválida ou expirada. Faça login novamente.');
  }
  return claims;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'pocket-travel-api' });
});

app.post('/api/auth/register', (req, res, next) => {
  try {
    const result = syncService.registerUser(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', (req, res, next) => {
  try {
    const result = syncService.loginUser(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.get('/api/trips', (req, res, next) => {
  try {
    const user = requireUser(req);
    const trips = syncService.listUserTrips(user.userId);
    res.json({ trips });
  } catch (err) {
    next(err);
  }
});

app.post('/api/trips', (req, res, next) => {
  try {
    const user = requireUser(req);
    const trip = syncService.publishTrip(req.body.trip, user);
    res.status(201).json({ trip });
  } catch (err) {
    next(err);
  }
});

app.post('/api/trips/join', (req, res, next) => {
  try {
    const user = requireUser(req);
    const trip = syncService.joinByInviteCode({
      inviteCode: String(req.body?.inviteCode ?? ''),
      personalBudgetCents:
        typeof req.body?.personalBudgetCents === 'number'
          ? req.body.personalBudgetCents
          : undefined,
      user,
    });
    res.json({ trip });
  } catch (err) {
    next(err);
  }
});

app.post('/api/trips/:tripId/sync', (req, res, next) => {
  try {
    const user = requireUser(req);
    const trip = syncService.syncTrip({
      tripId: req.params.tripId ?? '',
      user,
      participants: Array.isArray(req.body?.participants) ? req.body.participants : [],
      expenses: Array.isArray(req.body?.expenses) ? req.body.expenses : [],
      settlements: Array.isArray(req.body?.settlements) ? req.body.settlements : [],
    });
    res.json({ trip });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/trips/:tripId/participants/:participantId', (req, res, next) => {
  try {
    const user = requireUser(req);
    const trip = syncService.removeParticipant({
      tripId: req.params.tripId ?? '',
      participantId: req.params.participantId ?? '',
      requesterUserId: user.userId,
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
  console.log(`Pocket Travel API listening on port ${PORT}`);
});
