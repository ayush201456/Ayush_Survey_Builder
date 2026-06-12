import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { authRoutes } from './routes/auth'
import { publicRoutes } from './routes/public'
import { questionRoutes } from './routes/questions'
import { responseRoutes } from './routes/responses'
import { surveyRoutes } from './routes/surveys'

const app = new Hono<{ Bindings: Env }>()

// Enable CORS for local development
app.use(
  '/api/*',
  cors({
    origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
    credentials: true,
  }),
)

// Health check
app.get('/api/health', (c) => c.json({ status: 'ok' }))

// Mount route groups
app.route('/api/auth', authRoutes)
app.route('/api/surveys', surveyRoutes)
app.route('/api/public', publicRoutes)

// Nested routes: questions and responses are scoped under a survey
app.route('/api/surveys/:id/questions', questionRoutes)
app.route('/api/surveys/:id/responses', responseRoutes)

export default app
