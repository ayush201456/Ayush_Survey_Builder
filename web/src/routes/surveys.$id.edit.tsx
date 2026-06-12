import type { DragEndEvent } from '@dnd-kit/core'
// Drag & drop imports
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Question, QuestionType, Survey } from '../lib/types'
import { parseQuestionOptions } from '../lib/types'

export const Route = createFileRoute('/surveys/$id/edit')({
  component: EditSurveyPage,
})

function EditSurveyPage() {
  const { id } = Route.useParams()
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()

  const [survey, setSurvey] = useState<Survey | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [isFetching, setIsFetching] = useState(true)
  const [isSavingSurvey, setIsSavingSurvey] = useState(false)

  // Configure sensors for drag & drop
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Avoid triggering drag on simple clicks
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const fetchSurveyDetails = useCallback(async () => {
    try {
      const data = await apiFetch<{ survey: Survey; questions: Question[] }>(`/api/surveys/${id}`)
      setSurvey(data.survey)
      setQuestions(data.questions.sort((a, b) => a.position - b.position))
    } catch (error) {
      toast.error('Failed to load survey details')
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
      fetchSurveyDetails()
    }
  }, [user, isLoading, fetchSurveyDetails, navigate])

  const handleUpdateSurvey = async (updates: Partial<Survey>) => {
    if (!survey) return
    setIsSavingSurvey(true)
    try {
      await apiFetch(`/api/surveys/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
      setSurvey((prev) => (prev ? { ...prev, ...updates } : null))
    } catch (error) {
      toast.error('Failed to update survey settings')
      console.error(error)
    } finally {
      setIsSavingSurvey(false)
    }
  }

  const handleAddQuestion = async (type: QuestionType) => {
    try {
      const defaultOptions = type === 'multiple_choice' ? ['Option 1', 'Option 2'] : null
      const res = await apiFetch<Question>(`/api/surveys/${id}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          label: `New ${type === 'short_text' ? 'Text' : type === 'multiple_choice' ? 'Multiple Choice' : 'Rating'} Question`,
          is_required: false,
          options: defaultOptions,
        }),
      })
      setQuestions((prev) => [...prev, res])
      toast.success('Question added!')
    } catch (error) {
      toast.error('Failed to add question')
      console.error(error)
    }
  }

  const handleUpdateQuestion = async (
    qid: string,
    updates: Partial<Question> & { optionsList?: string[] },
  ) => {
    try {
      const { optionsList, ...rest } = updates
      const formattedUpdates = {
        ...rest,
        ...(optionsList ? { options: optionsList } : {}),
      }

      await apiFetch(`/api/surveys/${id}/questions/${qid}`, {
        method: 'PATCH',
        body: JSON.stringify(formattedUpdates),
      })

      setQuestions((prev) =>
        prev.map((q) => {
          if (q.id === qid) {
            const updated = { ...q, ...updates }
            if (updates.optionsList) {
              updated.options = JSON.stringify(updates.optionsList)
            }
            return updated
          }
          return q
        }),
      )
    } catch (error) {
      toast.error('Failed to update question')
      console.error(error)
    }
  }

  const handleDeleteQuestion = async (qid: string) => {
    if (!confirm('Are you sure you want to delete this question?')) return
    try {
      await apiFetch(`/api/surveys/${id}/questions/${qid}`, {
        method: 'DELETE',
      })
      setQuestions((prev) => prev.filter((q) => q.id !== qid))
      toast.success('Question deleted')
    } catch (error) {
      toast.error('Failed to delete question')
      console.error(error)
    }
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = questions.findIndex((q) => q.id === active.id)
    const newIndex = questions.findIndex((q) => q.id === over.id)

    const reordered = arrayMove(questions, oldIndex, newIndex)
    setQuestions(reordered)

    try {
      await apiFetch(`/api/surveys/${id}/questions/reorder`, {
        method: 'POST',
        body: JSON.stringify({
          orderedIds: reordered.map((q) => q.id),
        }),
      })
    } catch (error) {
      toast.error('Failed to save questions order')
      console.error(error)
      // Revert order on failure
      fetchSurveyDetails()
    }
  }

  if (isLoading || isFetching) {
    return (
      <div className="loading-page">
        <div className="spinner" />
      </div>
    )
  }

  if (!survey) return null

  const shareUrl = `${window.location.origin}/s/${survey.id}`

  return (
    <>
      <nav className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <Link to="/dashboard" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }}>
            ← Back to Dashboard
          </Link>
          <div style={{ width: 1, height: 20, background: 'var(--border-color)' }} />
          <input
            className="input"
            value={survey.title}
            onChange={(e) =>
              setSurvey((prev) => (prev ? { ...prev, title: e.target.value } : null))
            }
            onBlur={() => handleUpdateSurvey({ title: survey.title })}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '1.25rem',
              fontWeight: 700,
              padding: '4px 8px',
              width: 'auto',
              minWidth: '200px',
            }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            {isSavingSurvey && (
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Saving...</span>
            )}
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              {survey.is_published ? 'Published' : 'Draft'}
            </span>
            <div
              className={`toggle ${survey.is_published ? 'active' : ''}`}
              onClick={() => handleUpdateSurvey({ is_published: survey.is_published ? 0 : 1 })}
            />
          </div>
          {survey.is_published && (
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl)
                toast.success('Public survey link copied!')
              }}
            >
              Copy Link
            </button>
          )}
          <Link
            to="/surveys/$id/responses"
            params={{ id: survey.id }}
            className="btn btn-primary btn-sm"
          >
            View Responses
          </Link>
        </div>
      </nav>

      <div className="page-container fade-in">
        <div className="builder-layout">
          {/* Main workspace */}
          <div className="builder-questions">
            <div className="flex-between" style={{ marginBottom: 'var(--space-md)' }}>
              <h2>Questions</h2>
              <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={() => handleAddQuestion('short_text')}
                >
                  + Short Text
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={() => handleAddQuestion('multiple_choice')}
                >
                  + Multiple Choice
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={() => handleAddQuestion('rating')}
                >
                  + Rating
                </button>
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: 'var(--space-2xl)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: 'var(--space-md)' }}>✨</div>
                <h3>Your survey is empty</h3>
                <p
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.875rem',
                    marginTop: 'var(--space-xs)',
                  }}
                >
                  Click one of the buttons above to add your first question!
                </p>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={questions.map((q) => q.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {questions.map((q) => (
                    <SortableQuestionItem
                      key={q.id}
                      question={q}
                      onUpdate={handleUpdateQuestion}
                      onDelete={handleDeleteQuestion}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* Branding Sidebar */}
          <div
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-lg)',
              position: 'sticky',
              top: '90px',
            }}
          >
            <div>
              <h3 style={{ marginBottom: 'var(--space-xs)' }}>Survey Branding</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Customize the look and feel of your survey. Updates are saved automatically.
              </p>
            </div>

            <div className="form-group">
              <label className="label">Brand Color</label>
              <div className="color-picker-wrapper">
                <input
                  type="color"
                  value={survey.brand_color || '#6366f1'}
                  onChange={(e) => {
                    const color = e.target.value
                    setSurvey((prev) => (prev ? { ...prev, brand_color: color } : null))
                  }}
                  onBlur={(e) => handleUpdateSurvey({ brand_color: e.target.value })}
                />
                <span style={{ fontSize: '0.875rem', fontFamily: 'monospace' }}>
                  {survey.brand_color}
                </span>
              </div>
            </div>

            <div className="form-group">
              <label className="label" htmlFor="logo-url-input">
                Logo URL
              </label>
              <input
                id="logo-url-input"
                className="input"
                type="text"
                placeholder="https://example.com/logo.png"
                value={survey.brand_logo_url || ''}
                onChange={(e) => {
                  const url = e.target.value
                  setSurvey((prev) => (prev ? { ...prev, brand_logo_url: url || null } : null))
                }}
                onBlur={(e) =>
                  handleUpdateSurvey({ brand_logo_url: e.target.value.trim() || null })
                }
              />
            </div>

            {/* Custom live preview box */}
            <div style={{ marginTop: 'var(--space-md)' }}>
              <label className="label">Branding Preview</label>
              <div
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 'var(--space-md)',
                  minHeight: '120px',
                  justifyContent: 'center',
                }}
              >
                {survey.brand_logo_url ? (
                  <img
                    src={survey.brand_logo_url}
                    alt="Logo preview"
                    style={{ maxHeight: '36px', maxWidth: '100%', objectFit: 'contain' }}
                    onError={(e) => {
                      ;(e.target as HTMLElement).style.display = 'none'
                    }}
                  />
                ) : (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    No logo configured
                  </span>
                )}
                <button
                  className="btn"
                  style={{
                    background: survey.brand_color,
                    color: '#ffffff',
                    width: '100%',
                    fontSize: '0.75rem',
                    padding: '8px 12px',
                  }}
                  type="button"
                  disabled
                >
                  Submit Response
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

interface SortableQuestionItemProps {
  question: Question
  onUpdate: (qid: string, updates: Partial<Question> & { optionsList?: string[] }) => Promise<void>
  onDelete: (qid: string) => Promise<void>
}

function SortableQuestionItem({ question, onUpdate, onDelete }: SortableQuestionItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question.id,
  })

  const [label, setLabel] = useState(question.label)
  const options = parseQuestionOptions(question.options)
  const [newOption, setNewOption] = useState('')

  useEffect(() => {
    setLabel(question.label)
  }, [question.label])

  const style = {
    transform: transform ? CSS.Transform.toString(transform) : undefined,
    transition,
  }

  const handleAddOption = () => {
    if (!newOption.trim()) return
    const updated = [...options, newOption.trim()]
    onUpdate(question.id, { optionsList: updated })
    setNewOption('')
    toast.success('Option added')
  }

  const handleUpdateOption = (index: number, val: string) => {
    const updated = [...options]
    updated[index] = val.trim()
    onUpdate(question.id, { optionsList: updated })
  }

  const handleDeleteOption = (index: number) => {
    const updated = options.filter((_, i) => i !== index)
    onUpdate(question.id, { optionsList: updated })
    toast.success('Option removed')
  }

  return (
    <div ref={setNodeRef} style={style} className={`question-card ${isDragging ? 'dragging' : ''}`}>
      <div {...attributes} {...listeners} className="drag-handle" title="Drag to reorder">
        ⠿
      </div>

      <div className="question-card-content">
        <div className="question-card-header">
          <input
            className="input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={() => {
              if (label.trim() && label !== question.label) {
                onUpdate(question.id, { label: label.trim() })
              }
            }}
            style={{
              fontSize: '1rem',
              fontWeight: 600,
              background: 'transparent',
              border: 'none',
              padding: '2px 4px',
              borderBottom: '1px solid transparent',
            }}
            placeholder="Enter question label…"
          />
          <div className="question-card-actions">
            <select
              className="select"
              style={{ padding: '4px 8px', fontSize: '0.75rem', width: 'auto' }}
              value={question.type}
              onChange={(e) => onUpdate(question.id, { type: e.target.value as QuestionType })}
            >
              <option value="short_text">Short Text</option>
              <option value="multiple_choice">Multiple Choice</option>
              <option value="rating">Rating</option>
            </select>

            <button
              className="btn btn-ghost btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                fontSize: '0.75rem',
              }}
              type="button"
              onClick={() => onUpdate(question.id, { is_required: question.is_required ? 0 : 1 })}
            >
              Required
              <div
                className={`toggle ${question.is_required ? 'active' : ''}`}
                style={{ width: '32px', height: '18px' }}
              />
            </button>

            <button
              className="btn btn-danger btn-sm"
              style={{ padding: '4px 8px' }}
              type="button"
              onClick={() => onDelete(question.id)}
            >
              Delete
            </button>
          </div>
        </div>

        {/* Question type specific content */}
        {question.type === 'short_text' && (
          <div style={{ marginTop: 'var(--space-sm)' }}>
            <input
              className="input"
              type="text"
              placeholder="Respondent will answer with text…"
              disabled
            />
          </div>
        )}

        {question.type === 'multiple_choice' && (
          <div style={{ marginTop: 'var(--space-sm)' }}>
            <div className="options-editor">
              {options.map((option, idx) => (
                <div key={`${question.id}-opt-${idx}`} className="option-row">
                  <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>•</span>
                  <input
                    className="input input-sm"
                    value={option}
                    onChange={(e) => {
                      const updated = [...options]
                      updated[idx] = e.target.value
                      // Wait to save on blur to avoid excessive API requests
                    }}
                    onBlur={(e) => handleUpdateOption(idx, e.target.value)}
                    style={{ fontSize: '0.875rem', padding: '6px 10px' }}
                  />
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--color-error)' }}
                    type="button"
                    onClick={() => handleDeleteOption(idx)}
                    disabled={options.length <= 1}
                  >
                    Remove
                  </button>
                </div>
              ))}

              <div className="option-row" style={{ marginTop: 'var(--space-xs)' }}>
                <input
                  className="input input-sm"
                  placeholder="Add new option…"
                  value={newOption}
                  onChange={(e) => setNewOption(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddOption()
                  }}
                  style={{ fontSize: '0.875rem', padding: '6px 10px' }}
                />
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={handleAddOption}
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        )}

        {question.type === 'rating' && (
          <div style={{ marginTop: 'var(--space-sm)', display: 'flex', gap: 'var(--space-sm)' }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={`${question.id}-star-${star}`}
                className="rating-btn"
                style={{ cursor: 'default' }}
                type="button"
                disabled
              >
                {star}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
