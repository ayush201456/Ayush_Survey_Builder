import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Question, Survey, SurveyResponse } from '../lib/types'
import { parseAnswers } from '../lib/types'

export const Route = createFileRoute('/surveys/$id/responses')({
  component: ResponsesPage,
})

function ResponsesPage() {
  const { id } = Route.useParams()
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()

  const [survey, setSurvey] = useState<Survey | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [responses, setResponses] = useState<SurveyResponse[]>([])
  const [isFetching, setIsFetching] = useState(true)

  const fetchResponses = useCallback(async () => {
    try {
      // First get survey title
      const surveyData = await apiFetch<{ survey: Survey }>(`/api/surveys/${id}`)
      setSurvey(surveyData.survey)

      // Fetch responses and questions
      const data = await apiFetch<{
        responses: SurveyResponse[]
        questions: Question[]
      }>(`/api/surveys/${id}/responses`)

      setQuestions(data.questions.sort((a, b) => a.position - b.position))
      setResponses(data.responses)
    } catch (error) {
      toast.error('Failed to load responses')
      console.error(error)
      navigate({ to: '/dashboard' })
    } finally {
      setIsFetching(false)
    }
  }, [id, navigate])

  useEffect(() => {
    if (!isLoading && !user) {
      navigate({ to: '/login' })
    } else if (user) {
      fetchResponses()
    }
  }, [user, isLoading, fetchResponses, navigate])

  const exportToCSV = () => {
    if (responses.length === 0) return

    // Header row
    const headers = ['Submitted At', ...questions.map((q) => `"${q.label.replace(/"/g, '""')}"`)]

    // Data rows
    const rows = responses.map((resp) => {
      const answers = parseAnswers(resp.answers)
      const dateStr = new Date(resp.submitted_at * 1000).toLocaleString()

      const columns = [
        `"${dateStr}"`,
        ...questions.map((q) => {
          const val = answers[q.id]
          if (val === undefined || val === null) return '""'
          return `"${val.toString().replace(/"/g, '""')}"`
        }),
      ]

      return columns.join(',')
    })

    const csvContent = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `${survey?.title || 'survey'}_responses.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  if (isLoading || isFetching) {
    return (
      <div className="loading-page">
        <div className="spinner" />
      </div>
    )
  }

  if (!survey) return null

  return (
    <>
      <nav className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <Link
            to="/surveys/$id/edit"
            params={{ id: survey.id }}
            className="btn btn-ghost btn-sm"
            style={{ paddingLeft: 0 }}
          >
            ← Back to Editor
          </Link>
          <div style={{ width: 1, height: 20, background: 'var(--border-color)' }} />
          <span style={{ fontSize: '1rem', fontWeight: 600 }}>{survey.title} — Responses</span>
        </div>
        <div>
          {responses.length > 0 && (
            <button className="btn btn-secondary btn-sm" type="button" onClick={exportToCSV}>
              📥 Export CSV
            </button>
          )}
        </div>
      </nav>

      <div className="page-container fade-in">
        <div className="flex-between" style={{ marginBottom: 'var(--space-xl)' }}>
          <div>
            <h1>Survey Submissions</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '4px' }}>
              Total submissions: <strong>{responses.length}</strong>
            </p>
          </div>
        </div>

        {responses.length === 0 ? (
          <div className="empty-state card">
            <div className="empty-state-icon">📥</div>
            <h3>No responses yet</h3>
            <p>Once respondents fill out your survey, the data will show up here.</p>
            {survey.is_published ? (
              <a
                href={`${window.location.origin}/s/${survey.id}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 'var(--space-sm)' }}
              >
                Open Public Link
              </a>
            ) : (
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                (Publish your survey in the editor to start receiving responses)
              </span>
            )}
          </div>
        ) : (
          <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
            <table className="responses-table">
              <thead>
                <tr>
                  <th>Submitted At</th>
                  {questions.map((q) => (
                    <th key={q.id} title={q.label}>
                      {q.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {responses.map((resp) => {
                  const answers = parseAnswers(resp.answers)
                  return (
                    <tr key={resp.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {new Date(resp.submitted_at * 1000).toLocaleString()}
                      </td>
                      {questions.map((q) => {
                        const answer = answers[q.id]
                        return (
                          <td key={`${resp.id}-${q.id}`}>
                            {answer !== undefined && answer !== null && answer !== '' ? (
                              <span>{answer}</span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>-</span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
