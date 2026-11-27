import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import LoginModal, { useOAuthCallback } from '../components/LoginModal'
import { clearLoginData, hasUserSession } from '../utils/auth'
import { clearQuestionCategoryTreeCache } from '../utils/examCategory'
import { clearDedupedGetCache } from '../utils/requestDedupe'
import { clearManualTokenOnly } from '../utils/debugToken'
import { setOpenLoginHandler } from '../utils/authBridge'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [loginOpen, setLoginOpen] = useState(false)
  const [loggedIn, setLoggedIn] = useState(hasUserSession())

  const openLogin = useCallback(() => {
    setLoginOpen(true)
  }, [])

  const closeLogin = useCallback(() => {
    setLoginOpen(false)
  }, [])

  const refreshAuthState = useCallback(() => {
    setLoggedIn(hasUserSession())
  }, [])

  const handleLoginSuccess = useCallback(() => {
    clearQuestionCategoryTreeCache()
    clearDedupedGetCache()
    setLoggedIn(true)
    setLoginOpen(false)
  }, [])

  const requireLogin = useCallback(() => {
    if (hasUserSession()) {
      setLoggedIn(true)
      return true
    }
    setLoginOpen(true)
    return false
  }, [])

  const logout = useCallback(() => {
    clearQuestionCategoryTreeCache()
    clearDedupedGetCache()
    clearLoginData()
    clearManualTokenOnly()
    setLoggedIn(false)
  }, [])

  useEffect(() => {
    setOpenLoginHandler(openLogin)
    return () => setOpenLoginHandler(null)
  }, [openLogin])

  useOAuthCallback(handleLoginSuccess)

  const value = useMemo(
    () => ({
      loggedIn,
      loginOpen,
      openLogin,
      closeLogin,
      requireLogin,
      refreshAuthState,
      logout,
    }),
    [loggedIn, loginOpen, openLogin, closeLogin, requireLogin, refreshAuthState, logout],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      <LoginModal
        open={loginOpen}
        onClose={closeLogin}
        onSuccess={handleLoginSuccess}
      />
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
