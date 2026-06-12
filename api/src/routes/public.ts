import { Hono } from 'hono'
import { generateId, nowUnix } from '../lib/ids'

const publicRoutes = new Hono<{ Bindings: Env }>()

/** GET /api/public/surveys/:id — Fetch a published survey with its questions */
publicRoutes.get('/surveys/:id', async (c) => {
  try {
    const surveyId = c.req.param('id')

    const survey = await c.env.DB.prepare(
      'SELECT id, title, brand_color, brand_logo_url FROM surveys WHERE id = ? AND is_published = 1',
    )
      .bind(surveyId)
      .first()

    if (!survey) {
      return c.json({ error: 'Survey not found or not published' }, 404)
    }

    const questions = await c.env.DB.prepare(
      'SELECT id, type, label, is_required, options, position FROM questions WHERE survey_id = ? ORDER BY position ASC',
    )
      .bind(surveyId)
      .all()

    return c.json({ survey, questions: questions.results })
  } catch (error) {
    console.error('public survey error:', error)
    return c.json({ error: 'Failed to fetch survey' }, 500)
  }
})

/** POST /api/public/surveys/:id/respond — Submit a response (anonymous) */
publicRoutes.post('/surveys/:id/respond', async (c) => {
  try {
    const surveyId = c.req.param('id')

    const survey = await c.env.DB.prepare(
      'SELECT id FROM surveys WHERE id = ? AND is_published = 1',
    )
      .bind(surveyId)
      .first()

    if (!survey) {
      return c.json({ error: 'Survey not found or not published' }, 404)
    }

    const body = await c.req.json<{ answers?: Record<string, string | number> }>()

    if (!body.answers || typeof body.answers !== 'object') {
      return c.json({ error: 'Answers object is required' }, 400)
    }

    // Validate required questions are answered
    const questions = await c.env.DB.prepare(
      'SELECT id, is_required FROM questions WHERE survey_id = ?',
    )
      .bind(surveyId)
      .all<{ id: string; is_required: number }>()

    for (const question of questions.results) {
      if (question.is_required && !body.answers[question.id]) {
        return c.json({ error: `Required question ${question.id} is not answered` }, 400)
      }
    }

    const responseId = generateId()

    await c.env.DB.prepare(
      'INSERT INTO responses (id, survey_id, answers, submitted_at) VALUES (?, ?, ?, ?)',
    )
      .bind(responseId, surveyId, JSON.stringify(body.answers), nowUnix())
      .run()

    return c.json({ message: 'Response submitted', id: responseId }, 201)
  } catch (error) {
    console.error('submit response error:', error)
    return c.json({ error: 'Failed to submit response' }, 500)
  }
})

export { publicRoutes }
