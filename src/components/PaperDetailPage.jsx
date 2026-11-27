import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CLIENT_TYPE, GOODS_TYPE_CATEGORY, GOODS_TYPE_PAPER } from '../config/api'
import { useAuth } from '../contexts/AuthContext'
import { ensureWeChatPayReady, payExamOrder } from '../utils/examPay'
import { clearQuestionCategoryTreeCache } from '../utils/examCategory'
import { createExamOrder } from '../utils/examOrder'
import { markPaperListNeedsRefresh } from '../utils/paperListRefresh'
import { clearDedupedGetCache } from '../utils/requestDedupe'
import { apiRequest } from '../utils/request'
import '../styles/PaperDetailPage.css'

const ORDER_STATUS_MAP = {
  0: '待支付',
  1: '已支付',
  2: '已关闭',
}

const PAY_STATUS_MAP = {
  0: '未支付',
  1: '已支付',
}

const PAY_CHANNEL_MAP = {
  1: '微信',
  2: '支付宝',
  3: '应用内确认',
}

const ORDER_STATUS_CLASS = {
  0: 'pending',
  1: 'paid',
  2: 'closed',
}

function formatTime(value) {
  if (!value) return '-'
  return new Date(value).toLocaleString('zh-CN')
}

function isOrderUnpaid(detail) {
  if (!detail) return false
  return detail.status === 0 || detail.payStatus === 0
}

function markOrderPaid(detail) {
  return {
    ...detail,
    status: 1,
    payStatus: 1,
    payTime: new Date().toISOString(),
    entitlementActive: true,
  }
}

function PaperDetailPage() {
  const navigate = useNavigate()
  const { loggedIn, openLogin } = useAuth()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const payOrderIdParam = searchParams.get('payOrderId')
  const paperId = searchParams.get('paperId')
  const categoryIdParam = searchParams.get('categoryId')
  const autoPay = searchParams.get('autoPay') === '1'

  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const [payMessage, setPayMessage] = useState('')
  const [detail, setDetail] = useState(() => {
    const fromState = location.state?.order
    if (fromState) return fromState
    return null
  })
  const autoPayTriedRef = useRef(false)

  const resolveCategoryIdAfterPay = () => {
    if (categoryIdParam) return categoryIdParam
    if (location.state?.goodsType === 'category' && location.state?.categoryId != null) {
      return location.state.categoryId
    }
    if (detail?.categoryId != null) return detail.categoryId
    const goodsType = location.state?.order?.goodsType ?? detail?.goodsType
    if (goodsType === GOODS_TYPE_CATEGORY || location.state?.goodsType === 'category') {
      return detail?.goodsId ?? location.state?.order?.goodsId
    }
    return null
  }

  const handlePayOrder = async (targetPayOrderId) => {
    const payOrderId = targetPayOrderId || payOrderIdParam || detail?.payOrderId
    if (!payOrderId) return

    setPaying(true)
    setError('')
    setPayMessage('')

    try {
      await payExamOrder(payOrderId, {
        onSuccess: () => {
          setPayMessage('支付成功')
          setDetail((current) => markOrderPaid(current || { payOrderId }))
          clearQuestionCategoryTreeCache()
          clearDedupedGetCache()
          const categoryId = resolveCategoryIdAfterPay()
          if (categoryId != null) {
            markPaperListNeedsRefresh(categoryId)
            const categoryName =
              detail?.categoryName
              || location.state?.order?.categoryName
              || location.state?.categoryName
              || ''
            const nameQ = categoryName
              ? `&categoryName=${encodeURIComponent(categoryName)}`
              : ''
            navigate(`/main/paper-list?categoryId=${categoryId}${nameQ}`, { replace: true })
          }
        },
        onCancel: () => {
          setError('用户取消支付')
        },
        onFail: (err) => {
          setError(err?.errMsg || err?.message || '支付失败')
        },
      })
    } catch (err) {
      if (err.message !== '用户取消支付') {
        setError(err.message || '支付失败')
      }
    } finally {
      setPaying(false)
    }
  }

  const handleStartExam = async () => {
    if (!detail?.paperId) return
    setPaying(true)
    setError('')
    try {
      const result = await apiRequest('exam/record/start-exam', {
        method: 'POST',
        body: { paperId: detail.paperId, clientType: CLIENT_TYPE },
      })
      navigate(`/exam/record?recordId=${result.data}`)
    } catch (err) {
      setError(err.message || '开始做题失败')
    } finally {
      setPaying(false)
    }
  }

  const tryAutoPay = async (payOrderId, orderInfo) => {
    const autoPayKey = `_auto_pay_${payOrderId}`
    if (
      autoPay &&
      payOrderId &&
      isOrderUnpaid(orderInfo) &&
      !autoPayTriedRef.current &&
      !sessionStorage.getItem(autoPayKey)
    ) {
      autoPayTriedRef.current = true
      sessionStorage.setItem(autoPayKey, '1')
      await handlePayOrder(payOrderId)
    }
  }

  const ensureOrderAndLoad = async () => {
    setLoading(true)
    setError('')

    try {
      if (payOrderIdParam) {
        const orderData = location.state?.order || detail || {
          payOrderId: Number(payOrderIdParam),
          status: 0,
          payStatus: 0,
        }
        setDetail(orderData)
        await tryAutoPay(payOrderIdParam, orderData)
        return
      }

      const categoryId =
        categoryIdParam ?? (location.state?.goodsType === 'category' ? location.state?.categoryId : null)

      if (!paperId && !categoryId) {
        throw new Error('缺少支付单或商品参数')
      }

      const useCategory = Boolean(categoryId)
      const durationMonths = useCategory
        ? Number(searchParams.get('durationMonths') || location.state?.durationMonths || 1)
        : undefined

      const createResult = await createExamOrder({
        goodsType: useCategory ? GOODS_TYPE_CATEGORY : GOODS_TYPE_PAPER,
        goodsId: Number(useCategory ? categoryId : paperId),
        clientType: CLIENT_TYPE,
        durationMonths,
      })

      const order = createResult.data
      if (!order?.payOrderId) {
        throw new Error('创建订单失败，未返回支付单编号')
      }

      setDetail(order)
      const payQuery = useCategory
        ? `payOrderId=${order.payOrderId}&autoPay=1&categoryId=${encodeURIComponent(String(categoryId))}`
        : `payOrderId=${order.payOrderId}&autoPay=1`
      navigate(`/main/pay?${payQuery}`, {
        replace: true,
        state: { order, goodsType: useCategory ? 'category' : 'paper' },
      })
      await tryAutoPay(order.payOrderId, order)
    } catch (err) {
      setError(err.message || '获取订单信息失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    ensureWeChatPayReady().catch((err) => {
      console.warn('微信 JSAPI 初始化失败:', err.message)
    })
  }, [])

  useEffect(() => {
    if (!loggedIn) {
      openLogin()
      return
    }
    ensureOrderAndLoad()
  }, [payOrderIdParam, paperId, categoryIdParam, loggedIn, openLogin])

  const unpaid = isOrderUnpaid(detail)

  const renderDetailHero = () => {
    const statusClass = ORDER_STATUS_CLASS[detail?.status] || 'default'
    const statusLabel = ORDER_STATUS_MAP[detail?.status] ?? '订单详情'

    return (
      <header className={`detail-hero${detail ? ` status-${statusClass}` : ''}`}>
        <button type="button" className="detail-back-btn" onClick={() => navigate('/main/papers')}>
          ←
        </button>
        <div className="detail-hero-main">
          <h1>
            {detail?.paperName
              || detail?.goodsName
              || detail?.categoryName
              || '订单详情'}
          </h1>
          {detail ? (
            <div className="detail-hero-meta">
              <span className={`detail-status-tag ${statusClass}`}>{statusLabel}</span>
              {detail.orderNo && (
                <span className="detail-order-no">订单号 {detail.orderNo}</span>
              )}
            </div>
          ) : (
            <p className="detail-hero-desc">加载订单信息中...</p>
          )}
        </div>
        {detail && (
          <div className="detail-hero-price">
            <span className="detail-price-label">实付</span>
            <span className="detail-price-value">¥{detail.payAmount ?? 0}</span>
          </div>
        )}
      </header>
    )
  }

  if (!loggedIn) {
    return (
      <div className="paper-detail-page">
        <header className="detail-hero">
          <button type="button" className="detail-back-btn" onClick={() => navigate('/main/papers')}>
            ←
          </button>
          <div className="detail-hero-main">
            <h1>订单详情</h1>
          </div>
        </header>
        <div className="detail-status">
          <p>请先登录后继续</p>
          <button type="button" className="pay-button" onClick={openLogin}>立即登录</button>
        </div>
      </div>
    )
  }

  return (
    <div className="paper-detail-page">
      {renderDetailHero()}

      {loading && (
        <div className="detail-status">
          <div className="spinner" />
          <p>加载中...</p>
        </div>
      )}

      {error && (
        <div className="detail-error">
          <p>{error}</p>
          <button type="button" onClick={ensureOrderAndLoad}>重试</button>
        </div>
      )}

      {payMessage && (
        <div className="detail-success">
          <p>{payMessage}</p>
        </div>
      )}

      {!loading && detail && (
        <div className="detail-card">
          <div className="detail-section">
            <div className="detail-row">
              <span className="label">订单号</span>
              <span className="value">{detail.orderNo || '-'}</span>
            </div>
            <div className="detail-row">
              <span className="label">{detail.paperId != null ? '试卷编号' : '商品编号'}</span>
              <span className="value">
                {detail.paperId ?? detail.categoryId ?? detail.goodsId ?? '-'}
              </span>
            </div>
            <div className="detail-row">
              <span className="label">支付状态</span>
              <span className="value">{PAY_STATUS_MAP[detail.payStatus] ?? detail.payStatus}</span>
            </div>
            {detail.payChannel && (
              <div className="detail-row">
                <span className="label">支付渠道</span>
                <span className="value">{PAY_CHANNEL_MAP[detail.payChannel] ?? detail.payChannel}</span>
              </div>
            )}
            <div className="detail-row">
              <span className="label">权益状态</span>
              <span className="value">{detail.entitlementActive ? '有效' : '无效'}</span>
            </div>
            <div className="detail-row">
              <span className="label">下单时间</span>
              <span className="value">{formatTime(detail.createTime)}</span>
            </div>
            <div className="detail-row">
              <span className="label">支付时间</span>
              <span className="value">{formatTime(detail.payTime)}</span>
            </div>
            <div className="detail-row">
              <span className="label">支付截止</span>
              <span className="value">{formatTime(detail.expireTime)}</span>
            </div>
          </div>

          {unpaid && (
            <div className="pay-section">
              <button
                type="button"
                className="pay-button"
                disabled={paying}
                onClick={() => handlePayOrder()}
              >
                {paying ? '支付中...' : '立即支付'}
              </button>
            </div>
          )}

          {!unpaid && detail.paperId && (
            <button
              type="button"
              className="pay-button secondary"
              onClick={handleStartExam}
            >
              立即做题
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default PaperDetailPage
