import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { apiFetch } from '../lib/api'
import type { Question, Survey } from '../lib/types'
import { parseQuestionOptions } from '../lib/types'

export const Route = createFileRoute('/s/$id')({
  component: PublicSurveyPage,
})

function PublicSurveyPage() {
  const { id } = Route.useParams()
  const [survey, setSurvey] = useState<Survey | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Record<string, string | number>>({})
  const [isFetching, setIsFetching] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    const fetchPublicSurvey = async () => {
      try {
        const data = await apiFetch<{ survey: Survey; questions: Question[] }>(
          `/api/public/surveys/${id}`,
        )
        setSurvey(data.survey)
        setQuestions(data.questions.sort((a, b) => a.position - b.position))
      } catch (error) {
        console.error(error)
        setErrorMsg(error instanceof Error ? error.message : 'Survey not found or not published')
      } finally {
        setIsFetching(false)
      }
    }
    fetchPublicSurvey()
  }, [id])

  const handleSelectRadio = (questionId: string, option: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }))
  }

  const handleSelectRating = (questionId: string, rating: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: rating }))
  }

  const handleTextChange = (questionId: string, text: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: text }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate inputs
    for (const q of questions) {
      if (q.is_required && !answers[q.id]) {
        toast.error(`Please answer the required question: "${q.label}"`)
        return
      }
    }

    setIsSubmitting(true)
    try {
      await apiFetch(`/api/public/surveys/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      })
      setSubmitted(true)
      toast.success('Survey submitted successfully!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit survey')
      console.error(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isFetching) {
    return (
      <div className="loading-page">
        <div className="spinner" />
      </div>
    )
  }

  if (errorMsg || !survey) {
    return (
      <div className="login-page">
        <div
          className="card text-center"
          style={{ maxWidth: '480px', padding: 'var(--space-2xl)', textAlign: 'center' }}
        >
          <div style={{ fontSize: '3rem', marginBottom: 'var(--space-md)' }}>⚠️</div>
          <h2>Survey Unavailable</h2>
          <p style={{ color: 'var(--text-secondary)', marginTop: 'var(--space-sm)' }}>
            {errorMsg || 'This survey does not exist or has not been published yet.'}
          </p>
        </div>
      </div>
    )
  }

  // Set the theme dynamically based on the brand color
  const themeStyle = {
    '--brand-color': survey.brand_color || '#6366f1',
    '--brand-color-light': `${survey.brand_color}dd` || '#818cf8',
    '--brand-color-dark': `${survey.brand_color}ff` || '#4f46e5',
  } as React.CSSProperties

  if (submitted) {
    return (
      <div className="login-page" style={themeStyle}>
        <div className="card thank-you fade-in" style={{ maxWidth: '540px' }}>
          <div className="thank-you-icon">🎉</div>
          <h2>Thank You!</h2>
          <p style={{ color: 'var(--text-secondary)', marginTop: 'var(--space-sm)' }}>
            Your response to <strong>{survey.title}</strong> has been submitted.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div style={themeStyle}>
      <div className="public-survey fade-in">
        <div className="public-survey-header">
          {survey.brand_logo_url && (
            <img
              className="public-survey-logo"
              src={survey.brand_logo_url}
              alt="Survey Logo"
              onError={(e) => {
                ;(e.target as HTMLElement).style.display = 'none'
              }}
            />
          )}
          <h1>{survey.title}</h1>
          <p
            style={{
              color: 'var(--text-muted)',
              fontSize: '0.875rem',
              marginTop: 'var(--space-xs)',
            }}
          >
            Please fill out this survey. Required questions are marked with{' '}
            <span className="required-star">*</span>
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {questions.map((q, idx) => {
            const options = parseQuestionOptions(q.options)
            const currentValue = answers[q.id]

            return (
              <div key={q.id} className="public-question">
                <div className="public-question-label">
                  <span>
                    {idx + 1}. {q.label}
                  </span>
                  {q.is_required === 1 && <span className="required-star">*</span>}
                </div>

                {/* Question Types */}
                {q.type === 'short_text' && (
                  <input
                    className="input"
                    type="text"
                    placeholder="Type your answer here…"
                    value={(currentValue as string) || ''}
                    onChange={(e) => handleTextChange(q.id, e.target.value)}
                    required={q.is_required === 1}
                  />
                )}

                {q.type === 'multiple_choice' && (
                  <div className="radio-group">
                    {options.map((opt) => {
                      const isSelected = currentValue === opt
                      return (
                        <div
                          key={`${q.id}-opt-${opt}`}
                          className={`radio-option ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectRadio(q.id, opt)}
                        >
                          <div className="radio-dot" />
                          <span>{opt}</span>
                        </div>
                      )
                    })}
                  </div>
                )}

                {q.type === 'rating' && (
                  <div className="rating-group">
                    {[1, 2, 3, 4, 5].map((num) => {
                      const isSelected = currentValue === num
                      return (
                        <button
                          key={`${q.id}-rating-${num}`}
                          className={`rating-btn ${isSelected ? 'selected' : ''}`}
                          type="button"
                          onClick={() => handleSelectRating(q.id, num)}
                        >
                          {num}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          <button
            className="btn btn-primary"
            style={{
              width: '100%',
              marginTop: 'var(--space-md)',
              padding: '12px 24px',
              fontSize: '1rem',
            }}
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Submitting…' : 'Submit Response'}
          </button>
        </form>
      </div>
    </div>
  )
}
