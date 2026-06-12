import { Hono } from 'hono'
import type { AuthVariables } from '../lib/auth'
import { requireAuth } from '../lib/auth'

type ResponseEnv = { Bindings: Env; Variables: AuthVariables }

const responseRoutes = new Hono<ResponseEnv>()

responseRoutes.use('*', requireAuth())

/** GET /api/surveys/:id/responses — List all responses for a survey (owner only) */
responseRoutes.get('/', async (c) => {
  try {
    const userId = c.get('userId')
    const surveyId = c.req.param('id')

    // Verify ownership
    const survey = await c.env.DB.prepare('SELECT id FROM surveys WHERE id = ? AND user_id = ?')
      .bind(surveyId, userId)
      .first()

    if (!survey) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    const responses = await c.env.DB.prepare(
      'SELECT * FROM responses WHERE survey_id = ? ORDER BY submitted_at DESC',
    )
      .bind(surveyId)
      .all()

    // Also fetch questions for labeling
    const questions = await c.env.DB.prepare(
      'SELECT id, label, type FROM questions WHERE survey_id = ? ORDER BY position ASC',
    )
      .bind(surveyId)
      .all()

    return c.json({
      responses: responses.results,
      questions: questions.results,
    })
  } catch (error) {
    console.error('list responses error:', error)
    return c.json({ error: 'Failed to fetch responses' }, 500)
  }
})

export { responseRoutes }
