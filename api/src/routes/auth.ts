import { Hono } from 'hono'
import type { AuthVariables } from '../lib/auth'
import {
  createSession,
  generateOtp,
  storeVerificationCode,
  validateSession,
  verifyCode,
} from '../lib/auth'
import { generateId, nowUnix } from '../lib/ids'

type AuthEnv = { Bindings: Env; Variables: AuthVariables }

const authRoutes = new Hono<AuthEnv>()

/** POST /api/auth/send-code — Generate and store a 6-digit OTP for the given email */
authRoutes.post('/send-code', async (c) => {
  try {
    const body = await c.req.json<{ email?: string }>()
    const email = body.email?.trim().toLowerCase()

    if (!email?.includes('@')) {
      return c.json({ error: 'A valid email is required' }, 400)
    }

    const code = generateOtp()
    await storeVerificationCode(c.env.DB, email, code)

    // In development, return the code directly (no email service configured)
    return c.json({ message: 'Verification code sent', code })
  } catch (error) {
    console.error('send-code error:', error)
    return c.json({ error: 'Failed to send verification code' }, 500)
  }
})

/** POST /api/auth/verify-code — Verify OTP and create a session */
authRoutes.post('/verify-code', async (c) => {
  try {
    const body = await c.req.json<{ email?: string; code?: string }>()
    const email = body.email?.trim().toLowerCase()
    const code = body.code?.trim()

    if (!email || !code) {
      return c.json({ error: 'Email and code are required' }, 400)
    }

    const isValid = await verifyCode(c.env.DB, email, code)
    if (!isValid) {
      return c.json({ error: 'Invalid or expired code' }, 401)
    }

    // Upsert user — create if first login
    const existingUser = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>()

    let userId: string
    if (existingUser) {
      userId = existingUser.id
    } else {
      userId = generateId()
      await c.env.DB.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)')
        .bind(userId, email, nowUnix())
        .run()
    }

    const sessionId = await createSession(c.env.DB, userId)

    return c.json({ token: sessionId, userId, email })
  } catch (error) {
    console.error('verify-code error:', error)
    return c.json({ error: 'Failed to verify code' }, 500)
  }
})

/** POST /api/auth/logout — Invalidate the current session */
authRoutes.post('/logout', async (c) => {
  try {
    const authHeader = c.req.header('Authorization')
    const sessionId = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

    if (sessionId) {
      await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run()
    }

    return c.json({ message: 'Logged out' })
  } catch (error) {
    console.error('logout error:', error)
    return c.json({ error: 'Failed to logout' }, 500)
  }
})

/** GET /api/auth/me — Return current user info if session is valid */
authRoutes.get('/me', async (c) => {
  try {
    const authHeader = c.req.header('Authorization')
    const sessionId = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

    if (!sessionId) {
      return c.json({ user: null })
    }

    const userId = await validateSession(c.env.DB, sessionId)
    if (!userId) {
      return c.json({ user: null })
    }

    const user = await c.env.DB.prepare('SELECT id, email FROM users WHERE id = ?')
      .bind(userId)
      .first<{ id: string; email: string }>()

    return c.json({ user })
  } catch (error) {
    console.error('me error:', error)
    return c.json({ user: null })
  }
})

export { authRoutes }
