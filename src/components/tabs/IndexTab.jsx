import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CLIENT_TYPE, CREATE_ORDER_URL, GOODS_TYPE_PAPER, PAPER_PAGE_URL } from '../../config/api'
import { useAuth } from '../../contexts/AuthContext'
import { getUserInfo, hasUserSession } from '../../utils/auth'
import { buildLatestRecordByPaperId, fetchExamRecordPage } from '../../utils/examRecord'
import { apiRequest } from '../../utils/request'
import '../../styles/IndexTab.css'

const PAPER_TYPE_MAP = {
  1: '固定卷',
  2: '随机卷',
}

function buildPaperPageQuery({ pageNo, pageSize, name, paperType }) {
  const params = new URLSearchParams({
    pageNo: String(pageNo),
    pageSize: String(pageSize),
  })
  if (name?.trim()) params.set('name', name.trim())
  if (paperType) params.set('paperType', String(paperType))
  return params.toString()
}

function getPaperActionType(paper) {
  const isFree = paper.chargeType === 0
  if (isFree) return 'free_exam'
  if (paper.purchased) return 'exam'
  return 'buy'
}

function isAuthRelatedError(message) {
  return /未登录|登录|401|token|Token/i.test(message || '')
}

function IndexTab() {
  const navigate = useNavigate()
  const { loggedIn, requireLogin } = useAuth()
  const userInfo = getUserInfo()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [papers, setPapers] = useState([])
  const [recordByPaperId, setRecordByPaperId] = useState({})
  const [total, setTotal] = useState(0)
  const [pageNo, setPageNo] = useState(1)
  const [name, setName] = useState('')
  const [paperType, setPaperType] = useState('')
  const [actionPaperId, setActionPaperId] = useState(null)
  const pageSize = 10

  const loadRecordsForPapers = async (paperList) => {
    if (!hasUserSession() || !paperList.length) {
      setRecordByPaperId({})
      return
    }

    try {
      const result = await fetchExamRecordPage({
        pageNo: 1,
        pageSize: 200,
        recordType: 2,
      })
      setRecordByPaperId(
        buildLatestRecordByPaperId(result.data?.list || [], paperList.map((p) => p.id)),
      )
    } catch {
      setRecordByPaperId({})
    }
  }

  const fetchPaperList = async (page = 1, filters = {}) => {
    setLoading(true)
    setError('')

    const query = buildPaperPageQuery({
      pageNo: page,
      pageSize,
      name: filters.name ?? name,
      paperType: filters.paperType ?? paperType,
    })

    console.log('========== 首页试卷列表请求 ==========')
    console.log('URL:', `${PAPER_PAGE_URL}?${query}`)
    console.log('======================================')

    try {
      const result = await apiRequest(`exam/paper/page?${query}`, {
        skipLoginPrompt: true,
        skipAuth: !hasUserSession(),
      })
      const paperList = result.data?.list || []
      setPapers(paperList)
      setTotal(result.data?.total || 0)
      setPageNo(page)
      await loadRecordsForPapers(paperList)
    } catch (err) {
      if (!hasUserSession() && isAuthRelatedError(err.message)) {
        setPapers([])
        setTotal(0)
        setRecordByPaperId({})
      } else if (!isAuthRelatedError(err.message)) {
        setError(err.message || '获取试卷列表失败')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleBuy = async (paper, e) => {
    e.stopPropagation()
    if (!requireLogin()) return
    setActionPaperId(paper.id)

    const payload = {
      goodsType: GOODS_TYPE_PAPER,
      goodsId: paper.id,
      clientType: CLIENT_TYPE,
    }

    console.log('========== 创建订单接口请求 ==========')
    console.log('URL:', CREATE_ORDER_URL)
    console.log('Body:', JSON.stringify(payload, null, 2))
    console.log('======================================')

    try {
      const result = await apiRequest('exam/order/create', {
        method: 'POST',
        body: payload,
      })
      console.log('创建订单响应:', JSON.stringify(result, null, 2))

      const order = result.data
      if (!order?.payOrderId) {
        throw new Error('创建订单失败，未返回支付单编号')
      }

      navigate(`/main/pay?payOrderId=${order.payOrderId}&autoPay=1`, { state: { order } })
    } catch (err) {
      setError(err.message || '创建订单失败')
    } finally {
      setActionPaperId(null)
    }
  }

  const handleStartExam = async (paper, e) => {
    e.stopPropagation()
    if (!requireLogin()) return
    setActionPaperId(paper.id)

    const payload = { paperId: paper.id, clientType: CLIENT_TYPE }

    console.log('========== 开始考试接口请求 ==========')
    console.log('Body:', JSON.stringify(payload, null, 2))

    try {
      const result = await apiRequest('exam/record/start-exam', {
        method: 'POST',
        body: payload,
      })
      const recordId = result.data
      console.log('作答记录编号:', recordId)
      navigate(`/exam/record?recordId=${recordId}`)
    } catch (err) {
      setError(err.message || '开始做题失败')
    } finally {
      setActionPaperId(null)
    }
  }

  const handleSearch = (e) => {
    e.preventDefault()
    fetchPaperList(1)
  }

  const handlePaperTypeChange = (type) => {
    setPaperType(type)
    fetchPaperList(1, { paperType: type })
  }

  useEffect(() => {
    fetchPaperList(1)
  }, [])

  useEffect(() => {
    if (loggedIn && papers.length > 0) {
      loadRecordsForPapers(papers)
    } else if (!loggedIn) {
      setRecordByPaperId({})
    }
  }, [loggedIn])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const handleViewRecord = (e) => {
    e.stopPropagation()
    if (!requireLogin()) return
    navigate('/main/records')
  }

  const renderActionButton = (paper) => {
    const actionType = getPaperActionType(paper)
    const isLoading = actionPaperId === paper.id
    const hasRecord = Boolean(recordByPaperId[paper.id])
    const canExam = actionType === 'free_exam' || actionType === 'exam'

    if (canExam && hasRecord) {
      return (
        <div className="paper-action-group">
          <button
            type="button"
            className="paper-action-btn secondary"
            disabled={isLoading}
            onClick={handleViewRecord}
          >
            查看记录
          </button>
          <button
            type="button"
            className="paper-action-btn primary"
            disabled={isLoading}
            onClick={(e) => handleStartExam(paper, e)}
          >
            {isLoading ? '处理中...' : '重新答题'}
          </button>
        </div>
      )
    }

    if (actionType === 'free_exam') {
      return (
        <button
          type="button"
          className="paper-action-btn primary"
          disabled={isLoading}
          onClick={(e) => handleStartExam(paper, e)}
        >
          {isLoading ? '处理中...' : '免费做题'}
        </button>
      )
    }

    if (actionType === 'exam') {
      return (
        <button
          type="button"
          className="paper-action-btn primary"
          disabled={isLoading}
          onClick={(e) => handleStartExam(paper, e)}
        >
          {isLoading ? '处理中...' : '立即做题'}
        </button>
      )
    }

    return (
      <button
        type="button"
        className="paper-action-btn buy"
        disabled={isLoading}
        onClick={(e) => handleBuy(paper, e)}
      >
        {isLoading ? '处理中...' : '立即购买'}
      </button>
    )
  }

  return (
    <div className="index-tab">
      <div className="index-banner">
        <h1>题库学习</h1>
        <p>{userInfo?.nickname ? `欢迎回来，${userInfo.nickname}` : '欢迎使用在线题库'}</p>
      </div>

      <form className="paper-filters" onSubmit={handleSearch}>
        <input
          type="search"
          className="filter-input"
          placeholder="搜索试卷名称"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="filter-search-btn">搜索</button>
      </form>

      <div className="paper-type-tabs">
        <button type="button" className={paperType === '' ? 'active' : ''} onClick={() => handlePaperTypeChange('')}>
          全部
        </button>
        <button type="button" className={paperType === '1' ? 'active' : ''} onClick={() => handlePaperTypeChange('1')}>
          固定卷
        </button>
        <button type="button" className={paperType === '2' ? 'active' : ''} onClick={() => handlePaperTypeChange('2')}>
          随机卷
        </button>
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
          <button type="button" onClick={() => { setError(''); fetchPaperList(pageNo) }}>重试</button>
        </div>
      )}

      {!loading && !error && papers.length === 0 && (
        <div className="tab-empty">暂无试卷</div>
      )}

      {!loading && papers.length > 0 && (
        <ul className="paper-list">
          {papers.map((paper) => (
            <li key={paper.id} className="paper-card">
              <div className="paper-title">{paper.name}</div>
              <div className="paper-meta">
                <span>{PAPER_TYPE_MAP[paper.paperType] || '试卷'}</span>
                <span>总分 {paper.totalScore ?? '-'} / 及格 {paper.passScore ?? '-'}</span>
                <span>{paper.durationMinutes ? `${paper.durationMinutes} 分钟` : '不限时'}</span>
              </div>
              <div className="paper-card-footer">
                <div className="paper-tags">
                  {paper.chargeType === 0 ? (
                    <span className="tag free">免费</span>
                  ) : (
                    <span className="tag paid">¥{paper.price ?? 0}</span>
                  )}
                  {paper.purchased && paper.chargeType !== 0 && (
                    <span className="tag ok">已购买</span>
                  )}
                </div>
                {renderActionButton(paper)}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!loading && total > pageSize && (
        <div className="tab-pagination">
          <button type="button" disabled={pageNo <= 1} onClick={() => fetchPaperList(pageNo - 1)}>
            上一页
          </button>
          <span>{pageNo} / {totalPages}（共 {total} 条）</span>
          <button type="button" disabled={pageNo >= totalPages} onClick={() => fetchPaperList(pageNo + 1)}>
            下一页
          </button>
        </div>
      )}
    </div>
  )
}

export default IndexTab
