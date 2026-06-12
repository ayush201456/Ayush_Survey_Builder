/** Shared TypeScript types used across the frontend */

export type QuestionType = 'short_text' | 'multiple_choice' | 'rating'

export interface User {
  id: string
  email: string
}

export interface Survey {
  id: string
  user_id: string
  title: string
  is_published: number
  brand_color: string
  brand_logo_url: string | null
  created_at: number
  updated_at: number
  question_count?: number
  response_count?: number
}

export interface Question {
  id: string
  survey_id: string
  type: QuestionType
  label: string
  is_required: number
  options: string | null // JSON string of string[]
  position: number
  created_at: number
}

export interface SurveyResponse {
  id: string
  survey_id: string
  answers: string // JSON string of Record<string, string | number>
  submitted_at: number
}

/** Parsed options from a question's JSON options field */
export function parseQuestionOptions(optionsJson: string | null): string[] {
  if (!optionsJson) return []
  try {
    return JSON.parse(optionsJson) as string[]
  } catch {
    return []
  }
}

/** Parsed answers from a response's JSON answers field */
export function parseAnswers(answersJson: string): Record<string, string | number> {
  try {
    return JSON.parse(answersJson) as Record<string, string | number>
  } catch {
    return {}
  }
}
