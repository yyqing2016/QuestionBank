import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API_BASE, API_BASE_ADMIN } from '../config/api'
import '../styles/DeviceVoiceList.css'

// 存储 token 的 key
const ADMIN_TOKEN_KEY = 'adminAccessToken'
const ADMIN_REFRESH_TOKEN_KEY = 'adminRefreshToken'
const ADMIN_TOKEN_EXPIRES_KEY = 'adminTokenExpiresTime'
const ADMIN_TOKEN_CREATE_TIME_KEY = 'adminTokenCreateTime'
const ADMIN_USER_ID_KEY = 'adminUserId'

function DeviceVoiceList() {
  const [searchParams] = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [loginLoading, setLoginLoading] = useState(false)
  const [error, setError] = useState('')
  const [loginError, setLoginError] = useState('')
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [data, setData] = useState({
    list: [],
    total: 0
  })
  const [pagination, setPagination] = useState({
    pageNo: 1,
    pageSize: 50
  })
  const [loginForm, setLoginForm] = useState({
    tenantName: '芋道源码',
    username: 'admin',
    password: 'yangqing888',
    rememberMe: true
  })
  const [currentLocation, setCurrentLocation] = useState(null) // 当前获取的位置信息
  const [locationLoading, setLocationLoading] = useState(false) // 定位加载状态
  const [locationError, setLocationError] = useState('') // 定位错误信息
  const [editLocationLoading, setEditLocationLoading] = useState(false) // 编辑表单中的定位加载状态
  const [editLocationError, setEditLocationError] = useState('') // 编辑表单中的定位错误信息
  const [editingItem, setEditingItem] = useState(null) // 正在编辑的item ID
  const [editForm, setEditForm] = useState(null) // 编辑表单数据
  const [editLoading, setEditLoading] = useState(false) // 编辑加载状态
  const [editError, setEditError] = useState('') // 编辑错误信息
  const [detailLoading, setDetailLoading] = useState(false) // 获取详情加载状态

  // 从URL获取deviceId，默认为77
  const deviceId = searchParams.get('deviceId') || '77'

  // 检查 token 是否有效
  const checkTokenValid = () => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY)
    if (!token) {
      return false
    }

    const expiresTime = localStorage.getItem(ADMIN_TOKEN_EXPIRES_KEY)
    const createTime = localStorage.getItem(ADMIN_TOKEN_CREATE_TIME_KEY)

    if (expiresTime) {
      const expiresTimestamp = parseInt(expiresTime, 10)
      const currentTimestamp = Date.now()
      // 提前1分钟检查过期
      if (currentTimestamp >= expiresTimestamp - 60000) {
        clearAuthInfo()
        return false
      }
      return true
    }

    // 如果没有过期时间，使用创建时间计算（默认30分钟）
    if (createTime) {
      const createTimestamp = parseInt(createTime, 10)
      const thirtyMinutes = 30 * 60 * 1000
      const currentTimestamp = Date.now()
      if (currentTimestamp - createTimestamp >= thirtyMinutes - 60000) {
        clearAuthInfo()
        return false
      }
      return true
    }

    return false
  }

  // 清除认证信息
  const clearAuthInfo = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY)
    localStorage.removeItem(ADMIN_REFRESH_TOKEN_KEY)
    localStorage.removeItem(ADMIN_TOKEN_EXPIRES_KEY)
    localStorage.removeItem(ADMIN_TOKEN_CREATE_TIME_KEY)
    localStorage.removeItem(ADMIN_USER_ID_KEY)
    setIsLoggedIn(false)
  }

  // 初始化时检查登录状态
  useEffect(() => {
    const valid = checkTokenValid()
    setIsLoggedIn(valid)
  }, [])

  // 登录
  const handleLogin = async (e) => {
    e?.preventDefault()
    setLoginLoading(true)
    setLoginError('')
    
    try {
      const response = await fetch(`${API_BASE_ADMIN}system/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(loginForm)
      })

      if (!response.ok) {
        throw new Error(`登录请求失败: ${response.status}`)
      }

      const result = await response.json()

      if (result.code === 0 || result.code === '0') {
        // 保存 token
        if (result.data) {
          const { userId, accessToken, refreshToken, expiresTime } = result.data
          
          if (accessToken) {
            localStorage.setItem(ADMIN_TOKEN_KEY, accessToken)
            const currentTime = Date.now()
            localStorage.setItem(ADMIN_TOKEN_CREATE_TIME_KEY, String(currentTime))

            // 保存 userId
            if (userId !== undefined && userId !== null) {
              localStorage.setItem(ADMIN_USER_ID_KEY, String(userId))
            }

            // 保存 refreshToken
            if (refreshToken) {
              localStorage.setItem(ADMIN_REFRESH_TOKEN_KEY, refreshToken)
            }

            // 处理过期时间
            // 接口返回的 expiresTime 是毫秒级时间戳（13位数字）
            if (expiresTime) {
              const expiresValue = parseInt(expiresTime, 10)
              let expiresTimestamp

              if (expiresValue < 10000000000) {
                // 小于10位数，可能是秒级时间戳或有效时长（秒）
                if (expiresValue < 86400) {
                  // 小于一天的秒数，视为有效时长（秒），转换为毫秒后加上当前时间
                  expiresTimestamp = currentTime + expiresValue * 1000
                } else {
                  // 视为秒级时间戳，转换为毫秒
                  expiresTimestamp = expiresValue * 1000
                }
              } else if (expiresValue < 1000000000000) {
                // 10-12位数，可能是秒级时间戳
                expiresTimestamp = expiresValue * 1000
              } else {
                // 13位数及以上，已经是毫秒级时间戳（接口返回的格式）
                expiresTimestamp = expiresValue
              }

              // 确保过期时间不早于当前时间
              if (expiresTimestamp <= currentTime) {
                expiresTimestamp = currentTime + 30 * 60 * 1000 // 默认30分钟
              }

              localStorage.setItem(ADMIN_TOKEN_EXPIRES_KEY, String(expiresTimestamp))
            } else {
              // 默认30分钟过期
              localStorage.setItem(ADMIN_TOKEN_EXPIRES_KEY, String(currentTime + 30 * 60 * 1000))
            }

            setIsLoggedIn(true)
            // 登录成功后，useEffect 会自动触发 fetchData
          } else {
            setLoginError('登录成功但未返回 token')
          }
        } else {
          setLoginError('登录返回数据格式错误')
        }
      } else {
        setLoginError(result.msg || result.message || '登录失败')
      }
    } catch (err) {
      setLoginError(err.message || '登录请求失败，请重试')
      console.error('Login error:', err)
    } finally {
      setLoginLoading(false)
    }
  }

  // 刷新 accessToken
  const refreshAccessToken = useCallback(async () => {
    const refreshToken = localStorage.getItem(ADMIN_REFRESH_TOKEN_KEY)
    if (!refreshToken) {
      throw new Error('没有 refreshToken')
    }

    try {
      const response = await fetch(`${API_BASE}member/auth/refresh-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refreshToken })
      })

      if (!response.ok) {
        throw new Error(`刷新 token 请求失败: ${response.status}`)
      }

      const result = await response.json()

      if (result.code === 0 || result.code === '0') {
        if (result.data) {
          const { accessToken, refreshToken: newRefreshToken, expiresTime } = result.data

          if (accessToken) {
            localStorage.setItem(ADMIN_TOKEN_KEY, accessToken)
            const currentTime = Date.now()
            localStorage.setItem(ADMIN_TOKEN_CREATE_TIME_KEY, String(currentTime))

            // 保存新的 refreshToken（如果有）
            if (newRefreshToken) {
              localStorage.setItem(ADMIN_REFRESH_TOKEN_KEY, newRefreshToken)
            }

            // 处理过期时间
            if (expiresTime) {
              const expiresValue = parseInt(expiresTime, 10)
              let expiresTimestamp

              if (expiresValue < 10000000000) {
                if (expiresValue < 86400) {
                  expiresTimestamp = currentTime + expiresValue * 1000
                } else {
                  expiresTimestamp = expiresValue * 1000
                }
              } else if (expiresValue < 1000000000000) {
                expiresTimestamp = expiresValue * 1000
              } else {
                expiresTimestamp = expiresValue
              }

              if (expiresTimestamp <= currentTime) {
                expiresTimestamp = currentTime + 30 * 60 * 1000
              }

              localStorage.setItem(ADMIN_TOKEN_EXPIRES_KEY, String(expiresTimestamp))
            } else {
              localStorage.setItem(ADMIN_TOKEN_EXPIRES_KEY, String(currentTime + 30 * 60 * 1000))
            }

            return accessToken
          } else {
            throw new Error('刷新 token 成功但未返回新的 accessToken')
          }
        } else {
          throw new Error('刷新 token 返回数据格式错误')
        }
      } else {
        throw new Error(result.msg || result.message || '刷新 token 失败')
      }
    } catch (err) {
      console.error('Refresh token error:', err)
      throw err
    }
  }, [])

  // 获取列表数据
  const fetchData = useCallback(async (retryAfterRefresh = false) => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY)
    if (!token) {
      setIsLoggedIn(false)
      return
    }

    // 如果不是重试，则设置 loading 状态
    if (!retryAfterRefresh) {
      setLoading(true)
      setError('')
    }
    
    try {
      const params = new URLSearchParams({
        pageNo: pagination.pageNo.toString(),
        pageSize: pagination.pageSize.toString(),
        deviceId: deviceId
      })
      
      // 使用最新的 token（可能已经刷新过）
      const currentToken = localStorage.getItem(ADMIN_TOKEN_KEY)
      const response = await fetch(`${API_BASE_ADMIN}iot/device-voice/page?${params}`, {
        headers: {
          'Authorization': `Bearer ${currentToken}`
        }
      })

      // 如果返回 401 或 403，尝试刷新 token
      if (response.status === 401 || response.status === 403) {
        // 如果已经重试过，说明刷新失败，清除认证信息
        if (retryAfterRefresh) {
          clearAuthInfo()
          setError('登录已过期，请重新登录')
          setLoading(false)
          return
        }

        // 尝试刷新 token
        try {
          const newToken = await refreshAccessToken()
          // 刷新成功，使用新 token 重试请求
          return fetchData(true)
        } catch (refreshError) {
          // 刷新失败，清除认证信息
          clearAuthInfo()
          setError('登录已过期，请重新登录')
          setLoading(false)
          return
        }
      }
      
      const result = await response.json()
      
      if (result.code === 0) {
        // 根据 sort 字段排序（升序）
        const sortedList = (result.data.list || []).sort((a, b) => {
          // 处理 null 或 undefined 的情况
          const sortA = a.sort ?? 0
          const sortB = b.sort ?? 0
          return sortA - sortB
        })
        
        setData({
          list: sortedList,
          total: result.data.total || 0
        })
      } else {
        setError(result.msg || '获取数据失败')
      }
    } catch (err) {
      setError('网络请求失败，请稍后重试')
      console.error('Fetch error:', err)
    } finally {
      setLoading(false)
    }
  }, [pagination.pageNo, pagination.pageSize, deviceId, refreshAccessToken])

  // 初始化时获取数据（仅在已登录时）
  useEffect(() => {
    if (isLoggedIn) {
      fetchData()
    }
  }, [isLoggedIn, fetchData])

  // 处理分页变化
  const handlePageChange = (newPageNo) => {
    setPagination(prev => ({
      ...prev,
      pageNo: newPageNo
    }))
    // 滚动到顶部
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }


  // 格式化时间戳
  const formatTime = (timestamp) => {
    if (!timestamp) return '-'
    const date = new Date(timestamp)
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  }

  // 获取详情信息
  const fetchDetail = useCallback(async (id, retryAfterRefresh = false) => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY)
    if (!token) {
      setIsLoggedIn(false)
      return
    }

    setDetailLoading(true)
    setEditError('')

    try {
      const response = await fetch(`${API_BASE_ADMIN}iot/device-voice/get?id=${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      // 如果返回 401 或 403，尝试刷新 token
      if (response.status === 401 || response.status === 403) {
        if (retryAfterRefresh) {
          clearAuthInfo()
          setEditError('登录已过期，请重新登录')
          setDetailLoading(false)
          return
        }

        try {
          await refreshAccessToken()
          // 重试获取详情
          return fetchDetail(id, true)
        } catch (refreshError) {
          clearAuthInfo()
          setEditError('登录已过期，请重新登录')
          setDetailLoading(false)
          return
        }
      }

      const result = await response.json()

      if (result.code === 0) {
        setEditForm(result.data)
        setEditingItem(id)
      } else {
        setEditError(result.msg || '获取详情失败')
      }
    } catch (err) {
      setEditError('网络请求失败，请稍后重试')
      console.error('Fetch detail error:', err)
    } finally {
      setDetailLoading(false)
    }
  }, [refreshAccessToken])

  // 更新数据
  const handleUpdate = async (e) => {
    e?.preventDefault()
    if (!editForm) return

    const token = localStorage.getItem(ADMIN_TOKEN_KEY)
    if (!token) {
      setIsLoggedIn(false)
      return
    }

    setEditLoading(true)
    setEditError('')

    try {
      const response = await fetch(`${API_BASE_ADMIN}iot/device-voice/update`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(editForm)
      })

      // 如果返回 401 或 403，尝试刷新 token
      if (response.status === 401 || response.status === 403) {
        try {
          await refreshAccessToken()
          // 重试更新
          return handleUpdate(e)
        } catch (refreshError) {
          clearAuthInfo()
          setEditError('登录已过期，请重新登录')
          setEditLoading(false)
          return
        }
      }

      const result = await response.json()

      if (result.code === 0) {
        // 更新成功，关闭编辑表单并刷新列表
        setEditingItem(null)
        setEditForm(null)
        fetchData()
      } else {
        setEditError(result.msg || '更新失败')
      }
    } catch (err) {
      setEditError('网络请求失败，请稍后重试')
      console.error('Update error:', err)
    } finally {
      setEditLoading(false)
    }
  }

  // 取消编辑
  const handleCancelEdit = () => {
    setEditingItem(null)
    setEditForm(null)
    setEditError('')
    setEditLocationError('')
  }

  // 获取当前位置（用于编辑表单）
  const getLocationForEdit = () => {
    // 检查是否在 HTTPS 环境下（localhost 也允许）
    const isSecureContext = window.isSecureContext || 
                            window.location.protocol === 'https:' || 
                            window.location.hostname === 'localhost' ||
                            window.location.hostname === '127.0.0.1'
    
    if (!isSecureContext) {
      setEditLocationError('⚠️ 定位功能需要在 HTTPS 环境下使用，或使用 localhost 访问')
      setEditLocationLoading(false)
      return
    }

    if (!navigator.geolocation) {
      setEditLocationError('⚠️ 您的浏览器不支持地理定位功能')
      setEditLocationLoading(false)
      return
    }

    setEditLocationLoading(true)
    setEditLocationError('')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        // 自动填入编辑表单的经纬度字段
        setEditForm(prev => ({
          ...prev,
          latitude: parseFloat(latitude.toFixed(6)),
          longitude: parseFloat(longitude.toFixed(6))
        }))
        setEditLocationLoading(false)
      },
      (error) => {
        let errorMessage = '获取位置失败'
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = '⚠️ 用户拒绝了地理定位请求，请在浏览器设置中允许位置权限'
            break
          case error.POSITION_UNAVAILABLE:
            errorMessage = '⚠️ 位置信息不可用，请检查设备定位功能是否开启'
            break
          case error.TIMEOUT:
            errorMessage = '⚠️ 获取位置超时，请重试'
            break
          default:
            errorMessage = `⚠️ 未知错误: ${error.message || '获取位置失败'}`
            break
        }
        setEditLocationError(errorMessage)
        setEditLocationLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    )
  }

  // 获取当前位置（用于页面头部）
  const getCurrentLocation = () => {
    // 检查是否在 HTTPS 环境下（localhost 也允许）
    const isSecureContext = window.isSecureContext || 
                            window.location.protocol === 'https:' || 
                            window.location.hostname === 'localhost' ||
                            window.location.hostname === '127.0.0.1'
    
    if (!isSecureContext) {
      setLocationError('⚠️ 定位功能需要在 HTTPS 环境下使用，或使用 localhost 访问')
      setLocationLoading(false)
      return
    }

    if (!navigator.geolocation) {
      setLocationError('⚠️ 您的浏览器不支持地理定位功能')
      setLocationLoading(false)
      return
    }

    setLocationLoading(true)
    setLocationError('')
    setCurrentLocation(null)

    console.log('开始获取位置...')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        console.log('位置获取成功:', position)
        const { latitude, longitude } = position.coords
        setCurrentLocation({
          latitude: latitude.toFixed(6),
          longitude: longitude.toFixed(6),
          accuracy: position.coords.accuracy ? position.coords.accuracy.toFixed(2) : null
        })
        setLocationLoading(false)
      },
      (error) => {
        console.error('位置获取失败:', error)
        let errorMessage = '获取位置失败'
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = '⚠️ 用户拒绝了地理定位请求，请在浏览器设置中允许位置权限'
            break
          case error.POSITION_UNAVAILABLE:
            errorMessage = '⚠️ 位置信息不可用，请检查设备定位功能是否开启'
            break
          case error.TIMEOUT:
            errorMessage = '⚠️ 获取位置超时，请重试'
            break
          default:
            errorMessage = `⚠️ 未知错误: ${error.message || '获取位置失败'}`
            break
        }
        setLocationError(errorMessage)
        setLocationLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 15000, // 增加到 15 秒
        maximumAge: 0
      }
    )
  }

  // 计算总页数
  const totalPages = Math.ceil(data.total / pagination.pageSize)

  // 如果未登录，显示登录表单
  if (!isLoggedIn) {
    return (
      <div className="device-voice-list">
        <div className="login-container">
          <div className="login-card">
            <h2>管理员登录</h2>
            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label htmlFor="username">用户名</label>
                <input
                  id="username"
                  type="text"
                  value={loginForm.username}
                  onChange={(e) => setLoginForm(prev => ({ ...prev, username: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="password">密码</label>
                <input
                  id="password"
                  type="password"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm(prev => ({ ...prev, password: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    checked={loginForm.rememberMe}
                    onChange={(e) => setLoginForm(prev => ({ ...prev, rememberMe: e.target.checked }))}
                  />
                  <span>记住我</span>
                </label>
              </div>
              {loginError && (
                <div className="login-error">
                  <p>⚠️ {loginError}</p>
                </div>
              )}
              <button type="submit" className="login-btn" disabled={loginLoading}>
                {loginLoading ? '登录中...' : '登录'}
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="device-voice-list">
      <div className="list-header">
        <div className="header-top">
          <h2>设备语音列表</h2>
          <button onClick={clearAuthInfo} className="logout-btn">
            退出登录
          </button>
        </div>
        <div className="device-info">
          <span>设备ID: {deviceId}</span>
          <span className="total-count">共 {data.total} 条</span>
        </div>
      </div>

      {loading && (
        <div className="loading">
          <div className="loading-spinner"></div>
          <p>加载中...</p>
        </div>
      )}

      {error && (
        <div className="error-message">
          <p>⚠️ {error}</p>
          <button onClick={fetchData} className="retry-btn">重试</button>
        </div>
      )}

      {!loading && !error && (
        <>
          {data.list.length === 0 ? (
            <div className="empty-state">
              <p>暂无数据</p>
            </div>
          ) : (
            <div className="voice-list">
              {data.list.map((item) => (
                <div key={item.id} className="voice-item">
                  <div className="voice-item-header">
                    <div className="voice-info">
                      <h3 className="voice-name">{item.voiceName}</h3>
                      <div className="voice-meta">
                        <span className="voice-id">ID: {item.id}</span>
                        <span className="voice-sort">排序: {item.sort}</span>
                      </div>
                    </div>
                    <div className="voice-actions">
                      <button
                        className="edit-btn"
                        onClick={() => fetchDetail(item.id)}
                        disabled={detailLoading || editLoading}
                      >
                        {detailLoading && editingItem === item.id ? '加载中...' : '✏️ 编辑'}
                      </button>
                    </div>
                  </div>

                  <div className="voice-details">
                    <div className="detail-row">
                      <span className="detail-label">创建时间:</span>
                      <span className="detail-value">{formatTime(item.createTime)}</span>
                    </div>
                    {item.allowableDistance !== null && (
                      <div className="detail-row">
                        <span className="detail-label">接听范围:</span>
                        <span className="detail-value">{item.allowableDistance}米</span>
                      </div>
                    )}
                    {(item.latitude !== null || item.longitude !== null) && (
                      <div className="detail-row">
                        <span className="detail-label">位置:</span>
                        <span className="detail-value">
                          纬度: {item.latitude || '-'}, 经度: {item.longitude || '-'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 编辑表单 */}
                  {editingItem === item.id && editForm && (
                    <div className="edit-form-container">
                      <h4>编辑信息</h4>
                      <form onSubmit={handleUpdate}>
                        <div className="form-group">
                          <label htmlFor={`voiceName-${item.id}`}>语音名称</label>
                          <input
                            id={`voiceName-${item.id}`}
                            type="text"
                            value={editForm.voiceName || ''}
                            readOnly
                            className="location-input-readonly"
                          />
                        </div>
                        <div className="form-group">
                          <label htmlFor={`sort-${item.id}`}>排序</label>
                          <input
                            id={`sort-${item.id}`}
                            type="number"
                            value={editForm.sort || ''}
                            readOnly
                            className="location-input-readonly"
                          />
                        </div>
                        <div className="form-group">
                          <label htmlFor={`allowableDistance-${item.id}`}>接听范围（米）</label>
                          <input
                            id={`allowableDistance-${item.id}`}
                            type="number"
                            value={editForm.allowableDistance || ''}
                            onChange={(e) => setEditForm(prev => ({ ...prev, allowableDistance: e.target.value ? parseFloat(e.target.value) : null }))}
                            placeholder="留空表示无限制"
                          />
                        </div>
                        <div className="form-group">
                          <label htmlFor={`latitude-${item.id}`}>纬度</label>
                          <div className="location-input-wrapper">
                            <input
                              id={`latitude-${item.id}`}
                              type="number"
                              step="any"
                              value={editForm.latitude || ''}
                              readOnly
                              placeholder="点击下方按钮获取位置"
                              className="location-input-readonly"
                            />
                          </div>
                        </div>
                        <div className="form-group">
                          <label htmlFor={`longitude-${item.id}`}>经度</label>
                          <div className="location-input-wrapper">
                            <input
                              id={`longitude-${item.id}`}
                              type="number"
                              step="any"
                              value={editForm.longitude || ''}
                              readOnly
                              placeholder="点击下方按钮获取位置"
                              className="location-input-readonly"
                            />
                          </div>
                        </div>
                        <div className="form-group">
                          <div className="location-button-group">
                            <button
                              type="button"
                              onClick={getLocationForEdit}
                              className="get-location-btn"
                              disabled={editLocationLoading}
                            >
                              {editLocationLoading ? '⏳ 定位中...' : '📍 获取当前位置'}
                            </button>
                            {editLocationError && (
                              <div className="edit-location-error">
                                <span>{editLocationError}</span>
                              </div>
                            )}
                            {editForm.latitude && editForm.longitude && (
                              <div className="edit-location-success">
                                <span>✅ 已获取位置: 纬度 {editForm.latitude}, 经度 {editForm.longitude}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        {editError && (
                          <div className="edit-error">
                            <span>⚠️ {editError}</span>
                          </div>
                        )}
                        <div className="edit-form-actions">
                          <button type="submit" className="save-btn" disabled={editLoading}>
                            {editLoading ? '保存中...' : '💾 保存'}
                          </button>
                          <button type="button" className="cancel-btn" onClick={handleCancelEdit} disabled={editLoading}>
                            取消
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 分页组件 */}
          {data.total > 0 && (
            <div className="pagination">
              <button
                className="page-btn"
                disabled={pagination.pageNo === 1}
                onClick={() => handlePageChange(pagination.pageNo - 1)}
              >
                上一页
              </button>
              <span className="page-info">
                第 {pagination.pageNo} / {totalPages} 页
              </span>
              <button
                className="page-btn"
                disabled={pagination.pageNo >= totalPages}
                onClick={() => handlePageChange(pagination.pageNo + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default DeviceVoiceList
