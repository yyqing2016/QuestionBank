import { useEffect, useRef, useState } from 'react'
import {
  API_BASE,
  AUTH_STATE,
  SOCIAL_AUTH_REDIRECT_URL,
  SOCIAL_TYPE,
  TENANT_ID,
  WECHAT_LOGIN_URL,
} from '../config/api'
import { isUsingDebugToken, saveLoginData } from '../utils/auth'
import '../styles/AuthLogin.css'

function isWeChatBrowser() {
  return /micromessenger/i.test(navigator.userAgent)
}

function clearAuthParamsFromUrl() {
  const url = new URL(window.location.href)
  url.searchParams.delete('code')
  url.searchParams.delete('state')
  window.history.replaceState({}, '', url.toString())
}

function getUrlParams() {
  return new URLSearchParams(window.location.search)
}

function extractWeChatCode() {
  const codeFromQuery = getUrlParams().get('code')
  if (codeFromQuery) return codeFromQuery

  const hash = window.location.hash
  if (hash && hash.includes('code=')) {
    const hashQuery = hash.includes('?') ? hash.split('?')[1] : hash.replace(/^#/, '')
    const codeFromHash = new URLSearchParams(hashQuery).get('code')
    if (codeFromHash) return codeFromHash
  }

  return null
}

export function getOAuthRedirectUri() {
  const { origin, pathname } = window.location
  const path = pathname.startsWith('/main') ? pathname : '/main'
  return `${origin}${path}`
}

async function fetchSocialAuthRedirectUrl(redirectUri) {
  const url =
    `${SOCIAL_AUTH_REDIRECT_URL}?type=${SOCIAL_TYPE}` +
    `&redirectUri=${encodeURIComponent(redirectUri)}`
  const headers = { 'tenant-id': TENANT_ID }

  const response = await fetch(url, { method: 'GET', headers })
  if (!response.ok) {
    throw new Error(`授权接口请求失败: ${response.status}`)
  }

  const result = await response.json()
  const authUrl = result?.data
  if ((result.code === 0 || result.code === '0') && typeof authUrl === 'string' && authUrl.startsWith('http')) {
    return authUrl
  }

  throw new Error(result.msg || result.message || '未获取到微信授权地址')
}

function visitSocialAuthUrl(authUrl) {
  sessionStorage.setItem('_wx_auth_url', authUrl)
  window.location.href = authUrl
}

export async function loginWithWeChatCode(code, state) {
  const loginState = state || AUTH_STATE
  const payload = { code, state: loginState }
  const headers = {
    'Content-Type': 'application/json',
    'tenant-id': TENANT_ID,
  }

  const response = await fetch(WECHAT_LOGIN_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(`登录请求失败: ${response.status}`)
  }

  const data = await response.json()
  if (data.code === 0 || data.code === '0') {
    saveLoginData(data)
    clearAuthParamsFromUrl()
    return data
  }

  throw new Error(data.msg || data.message || '登录失败')
}

function LoginModal({ open, onClose, onSuccess }) {
  const [loading, setLoading] = useState(false)
  const [loadingText, setLoadingText] = useState('')
  const [error, setError] = useState('')
  const [isWeChat, setIsWeChat] = useState(false)

  useEffect(() => {
    if (open) {
      setIsWeChat(isWeChatBrowser())
      setError('')
    }
  }, [open])

  const handleWeChatLogin = async (code, state) => {
    setLoading(true)
    setLoadingText('正在登录...')
    setError('')

    try {
      await loginWithWeChatCode(code, state)
      onSuccess?.()
      onClose?.()
    } catch (err) {
      setError(err.message || '微信登录失败，请重试')
    } finally {
      setLoading(false)
      setLoadingText('')
    }
  }

  const startAuthFlow = async () => {
    setLoading(true)
    setLoadingText('正在获取授权链接...')
    setError('')

    try {
      const authLink = await fetchSocialAuthRedirectUrl(getOAuthRedirectUri())
      setLoadingText('正在跳转微信授权...')
      visitSocialAuthUrl(authLink)
    } catch (err) {
      setError(err.message || '发起授权失败，请重试')
      setLoading(false)
      setLoadingText('')
    }
  }

  if (!open) return null

  return (
    <div className="login-modal-overlay" onClick={onClose}>
      <div className="login-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="login-modal-close" onClick={onClose} aria-label="关闭">
          ×
        </button>
        <div className="auth-login">
          <div className="auth-card login-modal-card">
            <div className="auth-header">
              <div className="auth-icon">📚</div>
              <h1>登录题库</h1>
              <p>使用微信公众号授权登录</p>
            </div>

            {!isWeChat && (
              <div className="auth-alert warning">
                <p>请在微信中打开此页面</p>
                <p className="sub">或使用微信扫码访问</p>
              </div>
            )}

            {loading && (
              <div className="auth-status loading">
                <div className="spinner" />
                <p>{loadingText || '处理中...'}</p>
              </div>
            )}

            {error && (
              <div className="auth-alert error">
                <p>{error}</p>
              </div>
            )}

            {!loading && isWeChat && (
              <button type="button" className="btn btn-primary" onClick={startAuthFlow}>
                微信授权登录
              </button>
            )}

            {isUsingDebugToken() && (
              <div className="auth-alert" style={{ marginTop: '0.75rem', background: '#fffbe6', color: '#ad6800' }}>
                <p>本地调试模式：已自动注入 Token</p>
              </div>
            )}

            <div className="auth-footer">
              <span className="api-hint">API: {API_BASE}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function useOAuthCallback(onSuccess) {
  const handledRef = useRef(false)

  useEffect(() => {
    if (handledRef.current) return

    const code = extractWeChatCode()
    const state = getUrlParams().get('state')
    if (!code) return

    handledRef.current = true
    loginWithWeChatCode(code, state)
      .then(() => onSuccess?.())
      .catch((err) => {
        console.error('微信回调登录失败:', err.message)
        handledRef.current = false
      })
  }, [onSuccess])
}

export default LoginModal
