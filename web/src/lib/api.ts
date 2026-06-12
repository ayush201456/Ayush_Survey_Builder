/** API client for making authenticated requests to the backend */

const AUTH_TOKEN_KEY = 'survey_builder_token'

/** Get the stored auth token */
export function getToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY)
}

/** Store the auth token */
export function setToken(token: string): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token)
}

/** Remove the auth token */
export function removeToken(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY)
}

/** Make an authenticated API request */
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(path, {
    ...options,
    headers,
  })

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({ error: 'Request failed' }))
    const errorMessage = (errorBody as { error?: string }).error || `HTTP ${response.status}`
    throw new Error(errorMessage)
  }

  return response.json() as Promise<T>
}
