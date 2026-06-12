import type { Context, Next } from 'hono'
import { generateId, nowUnix } from './ids'

const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60 // 7 days
const OTP_LENGTH = 6
const OTP_EXPIRY_SECONDS = 10 * 60 // 10 minutes

/** Variables attached to authenticated requests */
export type AuthVariables = {
  userId: string
}

/** Generate a random 6-digit numeric OTP */
export function generateOtp(): string {
  const digits = Array.from({ length: OTP_LENGTH }, () => Math.floor(Math.random() * 10))
  return digits.join('')
}

/** Store a verification code for an email address */
export async function storeVerificationCode(
  db: D1Database,
  email: string,
  code: string,
): Promise<void> {
  const id = generateId()
  const expiresAt = nowUnix() + OTP_EXPIRY_SECONDS

  await db.prepare('DELETE FROM verification_codes WHERE email = ?').bind(email).run()

  await db
    .prepare('INSERT INTO verification_codes (id, email, code, expires_at) VALUES (?, ?, ?, ?)')
    .bind(id, email, code, expiresAt)
    .run()
}

/** Verify an OTP code for an email. Returns true if valid. */
export async function verifyCode(db: D1Database, email: string, code: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT * FROM verification_codes WHERE email = ? AND code = ? AND expires_at > ?')
    .bind(email, code, nowUnix())
    .first()

  if (!row) return false

  // Delete used code
  await db.prepare('DELETE FROM verification_codes WHERE email = ?').bind(email).run()
  return true
}

/** Create a session row in D1 and return the session ID */
export async function createSession(db: D1Database, userId: string): Promise<string> {
  const sessionId = generateId()
  const expiresAt = nowUnix() + SESSION_DURATION_SECONDS

  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(sessionId, userId, expiresAt)
    .run()

  return sessionId
}

/** Validate a session ID and return the user ID, or null if invalid/expired */
export async function validateSession(db: D1Database, sessionId: string): Promise<string | null> {
  const row = await db
    .prepare('SELECT user_id FROM sessions WHERE id = ? AND expires_at > ?')
    .bind(sessionId, nowUnix())
    .first<{ user_id: string }>()

  return row?.user_id ?? null
}

/** Hono middleware that requires a valid session token */
export function requireAuth() {
  return async (c: Context<{ Bindings: Env; Variables: AuthVariables }>, next: Next) => {
    const authHeader = c.req.header('Authorization')
    const sessionId = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

    if (!sessionId) {
      return c.json({ error: 'Authentication required' }, 401)
    }

    const userId = await validateSession(c.env.DB, sessionId)
    if (!userId) {
      return c.json({ error: 'Invalid or expired session' }, 401)
    }

    c.set('userId', userId)
    await next()
  }
}
