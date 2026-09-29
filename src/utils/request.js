import { API_BASE, REFRESH_TOKEN_URL, TENANT_ID } from '../config/api'
import {
  clearLoginData,
  getAccessToken,
  getRefreshToken,
  saveLoginData,
} from './auth'
import { requestOpenLogin } from './authBridge'
import { isDebugTokenEnabled } from './debugToken'

let refreshPromise = null

function isUnauthorized(response, data) {
  return (
    response.status === 401 ||
    data?.code === 401 ||
    data?.code === '401'
  )
}

function redirectToLogin() {
  clearLoginData()
  requestOpenLogin()
}

async function refreshAccessToken() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    redirectToLogin()
    throw new Error('登录已过期，请重新登录')
  }

  const url = `${REFRESH_TOKEN_URL}?refreshToken=${encodeURIComponent(refreshToken)}`

  console.log('========== 刷新 Token 接口请求 ==========')
  console.log('URL:', url)
  console.log('Method: POST')
  console.log('========================================')

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'tenant-id': TENANT_ID },
  })

  const data = await response.json()
  console.log('刷新 Token 响应:', JSON.stringify(data, null, 2))

  if ((data.code === 0 || data.code === '0') && data.data?.accessToken) {
    saveLoginData(data)
    return data.data.accessToken
  }

  redirectToLogin()
  throw new Error(data.msg || data.message || '刷新令牌失败，请重新登录')
}

function runRefreshToken() {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

export async function apiRequest(path, options = {}, retried = false) {
  const {
    method = 'GET',
    body,
    headers = {},
    skipAuthRetry = false,
    skipLoginPrompt = false,
    skipAuth = false,
  } = options
  const url = path.startsWith('http') ? path : `${API_BASE}${path.replace(/^\//, '')}`
  const isRefreshRequest = path.includes('refresh-token')

  const requestHeaders = {
    'tenant-id': TENANT_ID,
    ...headers,
  }

  const token = skipAuth ? '' : getAccessToken()
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`
  }

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json'
  }

  const response = await fetch(url, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const data = await response.json()

  if (isUnauthorized(response, data)) {
    if (skipLoginPrompt) {
      throw new Error(data.msg || data.message || '账号未登录')
    }

    if (
      !skipAuthRetry &&
      !retried &&
      !isRefreshRequest &&
      !isDebugTokenEnabled()
    ) {
      await runRefreshToken()
      return apiRequest(path, options, true)
    }

    redirectToLogin()
    throw new Error(data.msg || data.message || '账号未登录')
  }

  if (!response.ok) {
    throw new Error(data.msg || data.message || `请求失败: ${response.status}`)
  }

  if (data.code !== 0 && data.code !== '0') {
    throw new Error(data.msg || data.message || '请求失败')
  }

  return data
}
