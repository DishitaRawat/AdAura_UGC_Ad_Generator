import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'

/**
 * ProtectedRoute — Redirects unauthenticated users to /login.
 * Passes `from` in location state so login can redirect back after success.
 */
export default function ProtectedRoute({ children }) {
  const token = localStorage.getItem('adaura_token')
  const location = useLocation()

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}
