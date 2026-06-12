import { createFileRoute, Navigate } from '@tanstack/react-router'
import { useAuth } from '../lib/auth'

export const Route = createFileRoute('/')({
  component: IndexRedirect,
})

/** Redirects to dashboard if authenticated, otherwise to login */
function IndexRedirect() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="loading-page">
        <div className="spinner" />
      </div>
    )
  }

  if (user) {
    return <Navigate to="/dashboard" />
  }

  return <Navigate to="/login" />
}
