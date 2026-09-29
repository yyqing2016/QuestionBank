const MANUAL_TOKEN_KEY = 'manualDebugToken'
const TOKEN_KEY = 'accessToken'
const LOGIN_RESP_KEY = 'loginResp'

export function isDebugMode() {
  return import.meta.env.DEV || sessionStorage.getItem('vconsole') === '1'
}

export function isDebugTokenEnabled() {
  return Boolean(getManualToken())
}

export function getManualToken() {
  return localStorage.getItem(MANUAL_TOKEN_KEY) || ''
}

export function normalizeToken(token) {
  return (token || '').trim().replace(/^Bearer\s+/i, '')
}

export function applyManualToken(token) {
  const normalized = normalizeToken(token)
  if (!normalized) {
    throw new Error('Token 不能为空')
  }

  localStorage.setItem(MANUAL_TOKEN_KEY, normalized)
  localStorage.setItem(TOKEN_KEY, normalized)
  localStorage.setItem(LOGIN_RESP_KEY, JSON.stringify({
    code: 0,
    msg: '',
    data: { accessToken: normalized },
  }))

  console.log('[debugToken] 已写入手动 Token')
  return normalized
}

export function clearManualTokenOnly() {
  localStorage.removeItem(MANUAL_TOKEN_KEY)
}

export function clearDebugToken() {
  localStorage.removeItem(MANUAL_TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(LOGIN_RESP_KEY)

  console.log('[debugToken] 已清除调试 Token')
}

export function getDebugAccessToken() {
  return getManualToken()
}

export function getTokenForDebugInput() {
  return getManualToken() || localStorage.getItem(TOKEN_KEY) || ''
}

export function initDebugTokenFromUrl() {
  const params = new URLSearchParams(window.location.search)

  if (params.get('clearToken') === '1') {
    clearDebugToken()
    const url = new URL(window.location.href)
    url.searchParams.delete('clearToken')
    window.history.replaceState({}, '', url.toString())
  }
}

if (isDebugMode()) {
  window.__clearDebugToken = clearDebugToken
  window.__applyManualToken = applyManualToken
}
