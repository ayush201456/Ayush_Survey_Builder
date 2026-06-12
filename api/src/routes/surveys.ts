import { Hono } from 'hono'
import type { AuthVariables } from '../lib/auth'
import { requireAuth } from '../lib/auth'
import { generateId, nowUnix } from '../lib/ids'

type SurveyEnv = { Bindings: Env; Variables: AuthVariables }

const surveyRoutes = new Hono<SurveyEnv>()

// All survey routes require authentication
surveyRoutes.use('*', requireAuth())

/** GET /api/surveys — List all surveys owned by the current user */
surveyRoutes.get('/', async (c) => {
  try {
    const userId = c.get('userId')

    const surveys = await c.env.DB.prepare(`
        SELECT
          s.*,
          (SELECT COUNT(*) FROM questions WHERE survey_id = s.id) as question_count,
          (SELECT COUNT(*) FROM responses WHERE survey_id = s.id) as response_count
        FROM surveys s
        WHERE s.user_id = ?
        ORDER BY s.updated_at DESC
      `)
      .bind(userId)
      .all()

    return c.json({ surveys: surveys.results })
  } catch (error) {
    console.error('list surveys error:', error)
    return c.json({ error: 'Failed to fetch surveys' }, 500)
  }
})

/** POST /api/surveys — Create a new survey */
surveyRoutes.post('/', async (c) => {
  try {
    const userId = c.get('userId')
    const body = await c.req.json<{ title?: string }>()
    const title = body.title?.trim()

    if (!title) {
      return c.json({ error: 'Title is required' }, 400)
    }

    const id = generateId()
    const now = nowUnix()

    await c.env.DB.prepare(`
        INSERT INTO surveys (id, user_id, title, is_published, brand_color, brand_logo_url, created_at, updated_at)
        VALUES (?, ?, ?, 0, '#6366f1', NULL, ?, ?)
      `)
      .bind(id, userId, title, now, now)
      .run()

    return c.json({ id, title }, 201)
  } catch (error) {
    console.error('create survey error:', error)
    return c.json({ error: 'Failed to create survey' }, 500)
  }
})

/** GET /api/surveys/:id — Get survey with questions (owner only) */
surveyRoutes.get('/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const surveyId = c.req.param('id')

    const survey = await c.env.DB.prepare('SELECT * FROM surveys WHERE id = ? AND user_id = ?')
      .bind(surveyId, userId)
      .first()

    if (!survey) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    const questions = await c.env.DB.prepare(
      'SELECT * FROM questions WHERE survey_id = ? ORDER BY position ASC',
    )
      .bind(surveyId)
      .all()

    return c.json({ survey, questions: questions.results })
  } catch (error) {
    console.error('get survey error:', error)
    return c.json({ error: 'Failed to fetch survey' }, 500)
  }
})

/** PATCH /api/surveys/:id — Update survey (title, brand, published) */
surveyRoutes.patch('/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const surveyId = c.req.param('id')

    const existing = await c.env.DB.prepare('SELECT id FROM surveys WHERE id = ? AND user_id = ?')
      .bind(surveyId, userId)
      .first()

    if (!existing) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    const body = await c.req.json<{
      title?: string
      brand_color?: string
      brand_logo_url?: string
      is_published?: boolean
    }>()

    const updates: string[] = []
    const values: (string | number)[] = []

    if (body.title !== undefined) {
      updates.push('title = ?')
      values.push(body.title)
    }
    if (body.brand_color !== undefined) {
      updates.push('brand_color = ?')
      values.push(body.brand_color)
    }
    if (body.brand_logo_url !== undefined) {
      updates.push('brand_logo_url = ?')
      values.push(body.brand_logo_url)
    }
    if (body.is_published !== undefined) {
      updates.push('is_published = ?')
      values.push(body.is_published ? 1 : 0)
    }

    if (updates.length === 0) {
      return c.json({ error: 'No fields to update' }, 400)
    }

    updates.push('updated_at = ?')
    values.push(nowUnix())
    values.push(surveyId)

    await c.env.DB.prepare(`UPDATE surveys SET ${updates.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run()

    return c.json({ message: 'Survey updated' })
  } catch (error) {
    console.error('update survey error:', error)
    return c.json({ error: 'Failed to update survey' }, 500)
  }
})

/** DELETE /api/surveys/:id — Delete a survey and cascade */
surveyRoutes.delete('/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const surveyId = c.req.param('id')

    const existing = await c.env.DB.prepare('SELECT id FROM surveys WHERE id = ? AND user_id = ?')
      .bind(surveyId, userId)
      .first()

    if (!existing) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    // D1/SQLite cascades handle questions and responses
    await c.env.DB.prepare('DELETE FROM responses WHERE survey_id = ?').bind(surveyId).run()
    await c.env.DB.prepare('DELETE FROM questions WHERE survey_id = ?').bind(surveyId).run()
    await c.env.DB.prepare('DELETE FROM surveys WHERE id = ?').bind(surveyId).run()

    return c.json({ message: 'Survey deleted' })
  } catch (error) {
    console.error('delete survey error:', error)
    return c.json({ error: 'Failed to delete survey' }, 500)
  }
})

export { surveyRoutes }
