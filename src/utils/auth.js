import { getDebugAccessToken, isDebugTokenEnabled } from './debugToken'

const TOKEN_KEY = 'accessToken'
const REFRESH_TOKEN_KEY = 'refreshToken'
const LOGIN_RESP_KEY = 'loginResp'
const OPENID_KEY = 'openid'

export function getStoredLogin() {
  try {
    const raw = localStorage.getItem(LOGIN_RESP_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function getAccessToken() {
  const debugToken = getDebugAccessToken()
  if (debugToken) return debugToken
  return localStorage.getItem(TOKEN_KEY) || getStoredLogin()?.data?.accessToken || ''
}

export function isUsingDebugToken() {
  return isDebugTokenEnabled()
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY) || getStoredLogin()?.data?.refreshToken || ''
}

export function isLoggedIn() {
  return Boolean(getAccessToken())
}

/**
 * 是否与后端通信时可带 Token（含调试 Token、ACCESS_TOKEN 与 loginResp 内 token）
 * 与 getAccessToken / isLoggedIn 保持一致，避免出现「界面已登录但首页不拉 record/page」等问题。
 */
export function hasUserSession() {
  return Boolean(getAccessToken())
}

export function saveLoginData(data) {
  const payload = data.data || data
  const { accessToken, refreshToken, openid } = payload

  const stored = getStoredLogin()
  const nextLoginResp = {
    code: data.code ?? stored?.code ?? 0,
    msg: data.msg ?? stored?.msg ?? '',
    data: {
      ...(stored?.data || {}),
      ...payload,
    },
  }

  localStorage.setItem(LOGIN_RESP_KEY, JSON.stringify(nextLoginResp))
  if (accessToken) localStorage.setItem(TOKEN_KEY, accessToken)
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  if (openid) localStorage.setItem(OPENID_KEY, openid)
}

export function clearLoginData() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(LOGIN_RESP_KEY)
  localStorage.removeItem(OPENID_KEY)
  sessionStorage.removeItem('_wx_auth_url')
}

export function getUserInfo() {
  return getStoredLogin()?.data || null
}

export function getOpenId() {
  return getUserInfo()?.openid || localStorage.getItem(OPENID_KEY) || ''
}
