import { Hono } from 'hono'
import type { AuthVariables } from '../lib/auth'
import { requireAuth } from '../lib/auth'
import { generateId, nowUnix } from '../lib/ids'

type QuestionEnv = { Bindings: Env; Variables: AuthVariables }

const VALID_QUESTION_TYPES = ['short_text', 'multiple_choice', 'rating'] as const

const questionRoutes = new Hono<QuestionEnv>()

// All question routes require authentication
questionRoutes.use('*', requireAuth())

/** Verify the survey belongs to the current user. Returns survey id or null. */
async function verifySurveyOwnership(
  db: D1Database,
  surveyId: string,
  userId: string,
): Promise<boolean> {
  const survey = await db
    .prepare('SELECT id FROM surveys WHERE id = ? AND user_id = ?')
    .bind(surveyId, userId)
    .first()
  return survey !== null
}

/** POST /api/surveys/:id/questions — Add a question to a survey */
questionRoutes.post('/', async (c) => {
  try {
    const userId = c.get('userId') as string
    const surveyId = c.req.param('id') as string

    if (!(await verifySurveyOwnership(c.env.DB, surveyId, userId))) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    const body = await c.req.json<{
      type?: string
      label?: string
      is_required?: boolean
      options?: string[]
    }>()

    const type = body.type as (typeof VALID_QUESTION_TYPES)[number] | undefined
    if (!type || !VALID_QUESTION_TYPES.includes(type)) {
      return c.json({ error: `Type must be one of: ${VALID_QUESTION_TYPES.join(', ')}` }, 400)
    }

    const label = body.label?.trim() || 'Untitled Question'

    // Get the next position
    const lastQuestion = await c.env.DB.prepare(
      'SELECT MAX(position) as max_pos FROM questions WHERE survey_id = ?',
    )
      .bind(surveyId)
      .first<{ max_pos: number | null }>()
    const nextPosition = (lastQuestion?.max_pos ?? -1) + 1

    const id = generateId()
    const optionsJson = body.options ? JSON.stringify(body.options) : null

    await c.env.DB.prepare(`
        INSERT INTO questions (id, survey_id, type, label, is_required, options, position, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        id,
        surveyId,
        type,
        label,
        body.is_required ? 1 : 0,
        optionsJson,
        nextPosition,
        nowUnix(),
      )
      .run()

    // Touch survey updated_at
    await c.env.DB.prepare('UPDATE surveys SET updated_at = ? WHERE id = ?')
      .bind(nowUnix(), surveyId)
      .run()

    return c.json({ id, type, label, position: nextPosition }, 201)
  } catch (error) {
    console.error('add question error:', error)
    return c.json({ error: 'Failed to add question' }, 500)
  }
})

/** PATCH /api/surveys/:id/questions/:qid — Update a question */
questionRoutes.patch('/:qid', async (c) => {
  try {
    const userId = c.get('userId') as string
    const surveyId = c.req.param('id') as string
    const questionId = c.req.param('qid')

    if (!(await verifySurveyOwnership(c.env.DB, surveyId, userId))) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    const existing = await c.env.DB.prepare(
      'SELECT id FROM questions WHERE id = ? AND survey_id = ?',
    )
      .bind(questionId, surveyId)
      .first()

    if (!existing) {
      return c.json({ error: 'Question not found' }, 404)
    }

    const body = await c.req.json<{
      label?: string
      type?: string
      is_required?: boolean
      options?: string[]
    }>()

    const updates: string[] = []
    const values: (string | number)[] = []

    if (body.label !== undefined) {
      updates.push('label = ?')
      values.push(body.label)
    }
    if (body.type !== undefined) {
      if (!VALID_QUESTION_TYPES.includes(body.type as (typeof VALID_QUESTION_TYPES)[number])) {
        return c.json({ error: `Type must be one of: ${VALID_QUESTION_TYPES.join(', ')}` }, 400)
      }
      updates.push('type = ?')
      values.push(body.type)
    }
    if (body.is_required !== undefined) {
      updates.push('is_required = ?')
      values.push(body.is_required ? 1 : 0)
    }
    if (body.options !== undefined) {
      updates.push('options = ?')
      values.push(JSON.stringify(body.options))
    }

    if (updates.length === 0) {
      return c.json({ error: 'No fields to update' }, 400)
    }

    values.push(questionId)

    await c.env.DB.prepare(`UPDATE questions SET ${updates.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run()

    await c.env.DB.prepare('UPDATE surveys SET updated_at = ? WHERE id = ?')
      .bind(nowUnix(), surveyId)
      .run()

    return c.json({ message: 'Question updated' })
  } catch (error) {
    console.error('update question error:', error)
    return c.json({ error: 'Failed to update question' }, 500)
  }
})

/** DELETE /api/surveys/:id/questions/:qid — Delete a question */
questionRoutes.delete('/:qid', async (c) => {
  try {
    const userId = c.get('userId') as string
    const surveyId = c.req.param('id') as string
    const questionId = c.req.param('qid')

    if (!(await verifySurveyOwnership(c.env.DB, surveyId, userId))) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    await c.env.DB.prepare('DELETE FROM questions WHERE id = ? AND survey_id = ?')
      .bind(questionId, surveyId)
      .run()

    // Recompact positions
    const remaining = await c.env.DB.prepare(
      'SELECT id FROM questions WHERE survey_id = ? ORDER BY position ASC',
    )
      .bind(surveyId)
      .all<{ id: string }>()

    for (let i = 0; i < remaining.results.length; i++) {
      const question = remaining.results[i]
      if (question) {
        await c.env.DB.prepare('UPDATE questions SET position = ? WHERE id = ?')
          .bind(i, question.id)
          .run()
      }
    }

    await c.env.DB.prepare('UPDATE surveys SET updated_at = ? WHERE id = ?')
      .bind(nowUnix(), surveyId)
      .run()

    return c.json({ message: 'Question deleted' })
  } catch (error) {
    console.error('delete question error:', error)
    return c.json({ error: 'Failed to delete question' }, 500)
  }
})

/** POST /api/surveys/:id/questions/reorder — Reorder questions */
questionRoutes.post('/reorder', async (c) => {
  try {
    const userId = c.get('userId') as string
    const surveyId = c.req.param('id') as string

    if (!(await verifySurveyOwnership(c.env.DB, surveyId, userId))) {
      return c.json({ error: 'Survey not found' }, 404)
    }

    const body = await c.req.json<{ orderedIds?: string[] }>()
    const orderedIds = body.orderedIds

    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return c.json({ error: 'orderedIds array is required' }, 400)
    }

    for (let position = 0; position < orderedIds.length; position++) {
      const questionId = orderedIds[position]
      await c.env.DB.prepare('UPDATE questions SET position = ? WHERE id = ? AND survey_id = ?')
        .bind(position, questionId, surveyId)
        .run()
    }

    await c.env.DB.prepare('UPDATE surveys SET updated_at = ? WHERE id = ?')
      .bind(nowUnix(), surveyId)
      .run()

    return c.json({ message: 'Questions reordered' })
  } catch (error) {
    console.error('reorder questions error:', error)
    return c.json({ error: 'Failed to reorder questions' }, 500)
  }
})

export { questionRoutes }
