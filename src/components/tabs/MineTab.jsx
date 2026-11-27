import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { APP_VERSION } from '../../config/appVersion'
import { useAuth } from '../../contexts/AuthContext'
import { getAccessToken, getUserInfo, isUsingDebugToken } from '../../utils/auth'
import {
  applyManualToken,
  clearDebugToken,
  getTokenForDebugInput,
  isDebugMode,
} from '../../utils/debugToken'
import '../../styles/MineTab.css'

function MineTab() {
  const navigate = useNavigate()
  const { loggedIn, openLogin, logout, refreshAuthState } = useAuth()
  const userInfo = getUserInfo()
  const showDebugPanel = isDebugMode()

  const [tokenInput, setTokenInput] = useState(getTokenForDebugInput())
  const [debugMessage, setDebugMessage] = useState('')
  const [debugError, setDebugError] = useState('')

  const handleApplyToken = () => {
    setDebugError('')
    setDebugMessage('')
    try {
      applyManualToken(tokenInput)
      refreshAuthState()
      setDebugMessage('Token 已写入并生效')
    } catch (err) {
      setDebugError(err.message || '写入失败')
    }
  }

  const handleClearDebugToken = () => {
    clearDebugToken()
    setTokenInput('')
    setDebugMessage('Token 已清除')
    setDebugError('')
    refreshAuthState()
  }

  const copyTokenToClipboard = async (text) => {
    if (!text) return
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
    } finally {
      document.body.removeChild(ta)
    }
  }

  const handleCopyToken = async () => {
    setDebugError('')
    setDebugMessage('')
    const token = getAccessToken()
    if (!token) {
      setDebugError('当前没有可复制的 Token')
      return
    }
    try {
      await copyTokenToClipboard(token)
      setDebugMessage('Token 已复制到剪贴板')
    } catch {
      setDebugError('复制失败，请长按手动复制')
    }
  }

  const renderDebugPanel = () => {
    if (!showDebugPanel) return null

    const currentToken = getAccessToken()

    return (
      <div className="debug-token-panel">
        <p className="debug-token-title">调试模式 · 手动写入 Token</p>
        <p className="debug-token-hint">支持直接粘贴 accessToken，可带或不带 Bearer 前缀</p>
        <textarea
          className="debug-token-input"
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder="粘贴 Token..."
          rows={3}
        />
        <div className="debug-token-actions">
          <button type="button" className="debug-token-btn primary" onClick={handleApplyToken}>
            写入并应用
          </button>
          <button type="button" className="debug-token-btn secondary" onClick={handleCopyToken}>
            复制当前 Token
          </button>
          <button type="button" className="debug-token-btn danger" onClick={handleClearDebugToken}>
            清除 Token
          </button>
        </div>
        {isUsingDebugToken() && (
          <p className="debug-token-status">当前 Token：{currentToken.slice(0, 12)}...</p>
        )}
        {debugMessage && <p className="debug-token-success">{debugMessage}</p>}
        {debugError && <p className="debug-token-error">{debugError}</p>}
      </div>
    )
  }

  const displayName = userInfo?.nickname || '题库用户'
  const avatarText = loggedIn
    ? (displayName.charAt(0) || '用')
    : '👤'

  return (
    <div className="mine-tab">
      <header className="mine-tab-hero">
        <div className="mine-tab-hero-main">
          <div className="mine-tab-hero-avatar">{avatarText}</div>
          <div className="mine-tab-hero-text">
            <h1>{loggedIn ? displayName : '我的'}</h1>
            <p className="mine-tab-hero-desc">
              {loggedIn
                ? (userInfo?.openid ? `OpenID: ${userInfo.openid}` : '个人中心')
                : '登录后查看个人信息和订单'}
            </p>
          </div>
        </div>
        {!loggedIn && (
          <button type="button" className="mine-tab-hero-btn" onClick={openLogin}>
            登录
          </button>
        )}
      </header>

      {renderDebugPanel()}

      {loggedIn && (
        <>
          <div className="mine-menu">
            <button type="button" className="menu-item" onClick={() => navigate('/main/papers')}>
              <span>试卷订单</span>
              <span className="arrow">›</span>
            </button>
          </div>

          <button type="button" className="logout-btn" onClick={logout}>
            退出登录
          </button>
        </>
      )}

      <p className="mine-app-version">版本 {APP_VERSION}</p>
    </div>
  )
}

export default MineTab
