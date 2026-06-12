import { createFileRoute, Link, Navigate, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Survey } from '../lib/types'

export const Route = createFileRoute('/dashboard')({
  component: DashboardPage,
})

function DashboardPage() {
  const { user, isLoading, logout } = useAuth()
  const navigate = useNavigate()
  const [surveys, setSurveys] = useState<Survey[]>([])
  const [isFetching, setIsFetching] = useState(true)
  const [newTitle, setNewTitle] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [showCreateForm, setShowCreateForm] = useState(false)

  const fetchSurveys = useCallback(async () => {
    try {
      const data = await apiFetch<{ surveys: Survey[] }>('/api/surveys')
      setSurveys(data.surveys)
    } catch (error) {
      toast.error('Failed to load surveys')
      console.error(error)
    } finally {
      setIsFetching(false)
    }
  }, [])

  useEffect(() => {
    if (user) fetchSurveys()
  }, [user, fetchSurveys])

  if (isLoading) {
    return (
      <div className="loading-page">
        <div className="spinner" />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" />
  }

  const handleCreateSurvey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return

    setIsCreating(true)
    try {
      const data = await apiFetch<{ id: string }>('/api/surveys', {
        method: 'POST',
        body: JSON.stringify({ title: newTitle.trim() }),
      })
      toast.success('Survey created!')
      setNewTitle('')
      setShowCreateForm(false)
      navigate({ to: '/surveys/$id/edit', params: { id: data.id } })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create survey')
    } finally {
      setIsCreating(false)
    }
  }

  const handleDeleteSurvey = async (surveyId: string) => {
    if (!confirm('Delete this survey and all its responses?')) return

    try {
      await apiFetch(`/api/surveys/${surveyId}`, { method: 'DELETE' })
      setSurveys((prev) => prev.filter((s) => s.id !== surveyId))
      toast.success('Survey deleted')
    } catch (error) {
      toast.error('Failed to delete survey')
      console.error(error)
    }
  }

  const handleCopyLink = (surveyId: string) => {
    const url = `${window.location.origin}/s/${surveyId}`
    navigator.clipboard.writeText(url)
    toast.success('Public link copied!')
  }

  return (
    <>
      <nav className="navbar">
        <div className="navbar-brand">
          <span>DoCoDeGo</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{user.email}</span>
          <button className="btn btn-ghost btn-sm" type="button" onClick={logout}>
            Logout
          </button>
        </div>
      </nav>

      <div className="page-container fade-in">
        <div className="flex-between" style={{ marginBottom: 'var(--space-xl)' }}>
          <h1>My Surveys</h1>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => setShowCreateForm(!showCreateForm)}
          >
            + New Survey
          </button>
        </div>

        {showCreateForm && (
          <div className="card fade-in" style={{ marginBottom: 'var(--space-lg)' }}>
            <form onSubmit={handleCreateSurvey} style={{ display: 'flex', gap: 'var(--space-sm)' }}>
              <input
                className="input"
                placeholder="Survey title…"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                autoFocus
              />
              <button className="btn btn-primary" type="submit" disabled={isCreating}>
                {isCreating ? 'Creating…' : 'Create'}
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => setShowCreateForm(false)}
              >
                Cancel
              </button>
            </form>
          </div>
        )}

        {isFetching ? (
          <div className="loading-page">
            <div className="spinner" />
          </div>
        ) : surveys.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📋</div>
            <p>No surveys yet. Create your first one!</p>
          </div>
        ) : (
          <div className="survey-grid">
            {surveys.map((survey) => (
              <div key={survey.id} className="survey-card">
                <div className="survey-card-header">
                  <div>
                    <h3 style={{ marginBottom: 'var(--space-xs)' }}>{survey.title}</h3>
                    <span
                      className={
                        survey.is_published ? 'badge badge-success' : 'badge badge-warning'
                      }
                    >
                      {survey.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <div
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      background: survey.brand_color,
                      border: '2px solid rgba(255,255,255,0.1)',
                    }}
                  />
                </div>

                <div className="survey-card-stats">
                  <div className="stat">
                    <span className="stat-value">{survey.question_count ?? 0}</span>
                    <span className="stat-label">Questions</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">{survey.response_count ?? 0}</span>
                    <span className="stat-label">Responses</span>
                  </div>
                </div>

                <div
                  style={{ display: 'flex', gap: 'var(--space-sm)', marginTop: 'var(--space-md)' }}
                >
                  <Link
                    to="/surveys/$id/edit"
                    params={{ id: survey.id }}
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                  >
                    Edit
                  </Link>
                  <Link
                    to="/surveys/$id/responses"
                    params={{ id: survey.id }}
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                  >
                    Responses
                  </Link>
                  {survey.is_published ? (
                    <button
                      className="btn btn-ghost btn-sm"
                      type="button"
                      onClick={() => handleCopyLink(survey.id)}
                    >
                      🔗
                    </button>
                  ) : null}
                  <button
                    className="btn btn-danger btn-sm"
                    type="button"
                    onClick={() => handleDeleteSurvey(survey.id)}
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
