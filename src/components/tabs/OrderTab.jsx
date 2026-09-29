import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ORDER_PAGE_URL } from '../../config/api'
import { useAuth } from '../../contexts/AuthContext'
import { apiRequest } from '../../utils/request'
import '../../styles/OrderTab.css'

const ORDER_STATUS_MAP = {
  0: '待支付',
  1: '已支付',
  2: '已关闭',
}

const ORDER_STATUS_CLASS = {
  0: 'pending',
  1: 'paid',
  2: 'closed',
}

function buildOrderQuery({ pageNo, pageSize, status }) {
  const params = new URLSearchParams({
    pageNo: String(pageNo),
    pageSize: String(pageSize),
  })
  if (status !== '' && status !== undefined) {
    params.set('status', String(status))
  }
  return params.toString()
}

function OrderTab() {
  const navigate = useNavigate()
  const { loggedIn, requireLogin, openLogin } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [orders, setOrders] = useState([])
  const [total, setTotal] = useState(0)
  const [pageNo, setPageNo] = useState(1)
  const [status, setStatus] = useState('')
  const pageSize = 10

  const fetchOrders = async (page = 1, statusFilter = status) => {
    setLoading(true)
    setError('')

    const query = buildOrderQuery({ pageNo: page, pageSize, status: statusFilter })
    const url = `${ORDER_PAGE_URL}?${query}`

    console.log('========== 试卷订单列表接口请求 ==========')
    console.log('URL:', url)
    console.log('Method: GET')
    console.log('Query:', query)
    console.log('==========================================')

    try {
      const result = await apiRequest(`exam/order/page?${query}`)
      console.log('订单列表响应:', JSON.stringify(result, null, 2))

      setOrders(result.data?.list || [])
      setTotal(result.data?.total || 0)
      setPageNo(page)
    } catch (err) {
      setError(err.message || '获取订单列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleStatusChange = (nextStatus) => {
    if (!requireLogin()) return
    setStatus(nextStatus)
    fetchOrders(1, nextStatus)
  }

  useEffect(() => {
    if (loggedIn) {
      fetchOrders(1)
    } else {
      setLoading(false)
      setOrders([])
      setTotal(0)
    }
  }, [loggedIn])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="order-tab">
      <header className="order-tab-hero">
        <button type="button" className="order-back-btn" onClick={() => navigate('/main/mine')}>
          ←
        </button>
        <div className="order-tab-hero-main">
          <span className="order-tab-hero-icon" aria-hidden="true">🧾</span>
          <div className="order-tab-hero-text">
            <h1>试卷订单</h1>
            <p className="order-tab-hero-desc">
              {!loading && total > 0 ? `共 ${total} 笔订单` : '查看购买与支付记录'}
            </p>
          </div>
        </div>
        {!loading && total > 0 && (
          <div className="order-tab-hero-badge">
            <span className="order-tab-hero-badge-num">{total}</span>
            <span className="order-tab-hero-badge-label">笔</span>
          </div>
        )}
      </header>

      <div className="order-filter-tabs">
        {[
          { value: '', label: '全部' },
          { value: '0', label: '待支付' },
          { value: '1', label: '已支付' },
          { value: '2', label: '已关闭' },
        ].map((item) => (
          <button
            key={item.value}
            type="button"
            className={status === item.value ? 'active' : ''}
            onClick={() => handleStatusChange(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="tab-status">
          <div className="spinner" />
          <p>加载中...</p>
        </div>
      )}

      {error && (
        <div className="tab-error">
          <p>{error}</p>
          <button type="button" onClick={() => fetchOrders(pageNo)}>重试</button>
        </div>
      )}

      {!loggedIn && !loading && (
        <div className="tab-empty guest-hint">
          <p>登录后可查看试卷订单</p>
          <button type="button" className="guest-login-btn" onClick={openLogin}>
            立即登录
          </button>
        </div>
      )}

      {loggedIn && !loading && !error && orders.length === 0 && (
        <div className="tab-empty">暂无订单</div>
      )}

      {loggedIn && !loading && orders.length > 0 && (
        <ul className="order-list">
          {orders.map((order) => {
            const statusClass = ORDER_STATUS_CLASS[order.status] || 'default'
            const statusLabel = ORDER_STATUS_MAP[order.status] ?? order.status

            return (
              <li
                key={order.id}
                className={`order-card clickable status-${statusClass}`}
                onClick={() => {
                  if (!requireLogin()) return
                  navigate(`/main/pay?payOrderId=${order.payOrderId}`, { state: { order } })
                }}
              >
                <div className="order-card-head">
                  <div className="order-title">{order.paperName || order.goodsName || '试卷订单'}</div>
                  <span className={`order-status-tag ${statusClass}`}>{statusLabel}</span>
                </div>
                <div className="order-meta">
                  <span>订单号 {order.orderNo}</span>
                </div>
                <div className="order-footer">
                  <span className="order-price">¥{order.payAmount ?? 0}</span>
                  {order.status === 0 ? (
                    <span className="order-action">去支付 ›</span>
                  ) : (
                    <span className="order-arrow">›</span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && total > pageSize && (
        <div className="tab-pagination">
          <button type="button" disabled={pageNo <= 1} onClick={() => fetchOrders(pageNo - 1)}>
            上一页
          </button>
          <span>{pageNo} / {totalPages}</span>
          <button type="button" disabled={pageNo >= totalPages} onClick={() => fetchOrders(pageNo + 1)}>
            下一页
          </button>
        </div>
      )}
    </div>
  )
}

export default OrderTab
