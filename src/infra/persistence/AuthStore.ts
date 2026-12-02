import { getAppDb, STORE_AUTH } from './indexedDbClient.ts';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
}

export interface AuthSession {
  id: 'current';
  user: AuthUser;
  token: string;
}

export class AuthStore {
  async get(): Promise<AuthSession | null> {
    const db = await getAppDb();
    const row = (await db.get(STORE_AUTH, 'current')) as AuthSession | undefined;
    return row ?? null;
  }

  async save(user: AuthUser, token: string): Promise<AuthSession> {
    const db = await getAppDb();
    const session: AuthSession = { id: 'current', user, token };
    await db.put(STORE_AUTH, session);
    return session;
  }

  async clear(): Promise<void> {
    const db = await getAppDb();
    await db.delete(STORE_AUTH, 'current');
  }
}
