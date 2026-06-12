import { createFileRoute, Navigate } from '@tanstack/react-router'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

type LoginStep = 'email' | 'otp'

function LoginPage() {
  const { user, login } = useAuth()
  const [step, setStep] = useState<LoginStep>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Already logged in — redirect
  if (user) {
    return <Navigate to="/dashboard" />
  }

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return

    setIsSubmitting(true)
    try {
      const data = await apiFetch<{ code?: string }>('/api/auth/send-code', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      })

      // In dev mode, the API returns the code directly
      if (data.code) {
        setDevCode(data.code)
      }

      setStep('otp')
      toast.success('Verification code sent!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to send code')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return

    setIsSubmitting(true)
    try {
      const data = await apiFetch<{ token: string; userId: string; email: string }>(
        '/api/auth/verify-code',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), code: code.trim() }),
        },
      )

      login(data.token, { id: data.userId, email: data.email })
      toast.success('Welcome!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Invalid code')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <div className="card login-card fade-in">
        <div className="login-title">
          <h1>
            <span
              style={{
                background: 'linear-gradient(135deg, #6366f1, #a78bfa)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              DoCoDeGo
            </span>
          </h1>
          <p>{step === 'email' ? 'Sign in to build surveys' : 'Enter your verification code'}</p>
        </div>

        {step === 'email' ? (
          <form onSubmit={handleSendCode}>
            <div className="form-group">
              <label className="label" htmlFor="login-email">
                Email address
              </label>
              <input
                id="login-email"
                className="input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={isSubmitting}
              style={{ width: '100%' }}
            >
              {isSubmitting ? 'Sending…' : 'Send Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode}>
            {devCode && (
              <div
                style={{
                  background: 'rgba(99, 102, 241, 0.1)',
                  border: '1px solid rgba(99, 102, 241, 0.2)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-md)',
                  marginBottom: 'var(--space-md)',
                  textAlign: 'center',
                  fontSize: '0.8125rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <div style={{ marginBottom: '4px' }}>Dev mode — your code is:</div>
                <div
                  style={{
                    fontSize: '1.5rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    letterSpacing: '0.15em',
                  }}
                >
                  {devCode}
                </div>
              </div>
            )}
            <div className="form-group">
              <label className="label" htmlFor="login-code">
                Verification code
              </label>
              <input
                id="login-code"
                className="input"
                type="text"
                placeholder="Enter 6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                autoFocus
                maxLength={6}
                style={{ textAlign: 'center', letterSpacing: '0.2em', fontSize: '1.25rem' }}
              />
            </div>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={isSubmitting}
              style={{ width: '100%' }}
            >
              {isSubmitting ? 'Verifying…' : 'Verify & Sign In'}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setStep('email')
                setCode('')
                setDevCode('')
              }}
              style={{ width: '100%', marginTop: 'var(--space-sm)' }}
            >
              ← Back to email
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
