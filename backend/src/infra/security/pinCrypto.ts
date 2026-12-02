import crypto from 'node:crypto';

export function normalizeUsername(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._-]/g, '');
  if (cleaned.length < 3) {
    throw new Error('O @usuário deve ter pelo menos 3 caracteres (letras, números, . ou _).');
  }
  return `@${cleaned}`;
}

export function hashPassword(password: string): string {
  const clean = password.trim();
  if (clean.length < 4) {
    throw new Error('A senha deve ter pelo menos 4 caracteres.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password.trim(), salt, 32);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface UserClaims {
  userId: string;
  username: string;
  name: string;
  exp: number;
}

export function signUserToken(
  claims: Omit<UserClaims, 'exp'>,
  secret: string,
  ttlSeconds = 60 * 60 * 24 * 90 // 90 days
): string {
  const payload: UserClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyUserToken(token: string, secret: string): UserClaims | null {
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as UserClaims;
    if (claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}
