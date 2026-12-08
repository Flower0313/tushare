import { useEffect, useState } from 'react'
import { AUTH_REQUIRED_EVENT, isAuthRequired } from '../api/client'

/** Tracks the session-level 401 condition raised by the request layer. */
export function useAuthRequired(): boolean {
  const [required, setRequired] = useState(isAuthRequired)
  useEffect(() => {
    const update = () => setRequired(isAuthRequired())
    window.addEventListener(AUTH_REQUIRED_EVENT, update)
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, update)
  }, [])
  return required
}
