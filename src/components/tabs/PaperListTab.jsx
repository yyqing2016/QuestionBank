import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CLIENT_TYPE, GOODS_TYPE_CATEGORY } from '../../config/api'
import { useAuth } from '../../contexts/AuthContext'
import { hasUserSession } from '../../utils/auth'
import {
  fetchQuestionCategoryDetail,
  getCategoryPriceByDuration,
  getCategoryRecordId,
  isCategoryEntitled,
  isChargeTypeFree,
  isChargeTypePaid,
  isCategoryFree,
} from '../../utils/examCategory'
import {
  CATEGORY_DURATION_PLANS,
  createExamOrder,
  getCategoryDurationLabel,
} from '../../utils/examOrder'
import { consumePaperListRefresh } from '../../utils/paperListRefresh'
import { buildLatestRecordByPaperId, fetchExamRecordPage } from '../../utils/examRecord'
import { fetchPaperPageByQuery } from '../../utils/examPaper'
import { clearDedupedGetCache } from '../../utils/requestDedupe'
import { apiRequest } from '../../utils/request'
import AlertDialog from '../AlertDialog'
import '../../styles/IndexTab.css'
import '../../styles/PaperListTab.css'

const PAPER_TYPE_MAP = {
  1: '固定卷',
  2: '随机卷',
}

function buildPaperPageQuery({ pageNo, pageSize, name, paperType, categoryId }) {
  const params = new URLSearchParams({
    pageNo: String(pageNo),
    pageSize: String(pageSize),
  })
  if (name?.trim()) params.set('name', name.trim())
  if (paperType) params.set('paperType', String(paperType))
  if (categoryId != null && categoryId !== '') {
    params.set('categoryId', String(categoryId))
  }
  return params.toString()
}

function canUsePaper(paper, category) {
  if (isChargeTypeFree(paper?.chargeType)) return true
  if (isChargeTypePaid(paper?.chargeType)) {
    if (paper.purchased === true) return true
    if (category && (isCategoryFree(category) || isCategoryEntitled(category))) return true
  }
  return paper.purchased === true
}

function getPaperActionType(paper, category) {
  if (!canUsePaper(paper, category)) return 'locked'
  return isChargeTypeFree(paper?.chargeType) ? 'free_exam' : 'exam'
}

function isAuthRelatedError(message) {
  return /未登录|登录|401|token|Token/i.test(message || '')
}

function PaperListTab() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const categoryIdParam = searchParams.get('categoryId')
  const { loggedIn, requireLogin } = useAuth()

  const [category, setCategory] = useState(location.state?.category ?? null)
  const [loading, setLoading] = useState(true)
  const [errorAlert, setErrorAlert] = useState(null)
  const [papers, setPapers] = useState([])
  const [recordByPaperId, setRecordByPaperId] = useState({})
  const [total, setTotal] = useState(0)
  const [pageNo, setPageNo] = useState(1)
  const [name, setName] = useState('')
  const [actionPaperId, setActionPaperId] = useState(null)
  const [actionCategoryId, setActionCategoryId] = useState(null)
  const [durationMonths, setDurationMonths] = useState(1)
  const pageSize = 10

  const categoryId = categoryIdParam || getCategoryRecordId(category)

  const showErrorAlert = (message, retry) => {
    if (!message) return
    setErrorAlert({ message, retry })
  }

  const clearErrorAlert = () => setErrorAlert(null)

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
    if (!categoryId) {
      showErrorAlert('缺少科目参数，请从首页选择科目')
      setLoading(false)
      return
    }

    setLoading(true)
    clearErrorAlert()

    const query = buildPaperPageQuery({
      pageNo: page,
      pageSize,
      name: filters.name ?? name,
      paperType: filters.paperType ?? '',
      categoryId,
    })

    try {
      const result = await fetchPaperPageByQuery(query, {
        skipAuth: !hasUserSession(),
        force: Boolean(filters.force),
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
        showErrorAlert(err.message || '获取试卷列表失败', () => fetchPaperList(page))
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!categoryId) {
      showErrorAlert('缺少科目参数，请从首页选择科目')
      setLoading(false)
      return
    }

    let active = true
    const refreshAfterPay = consumePaperListRefresh(categoryId)
    if (refreshAfterPay) {
      clearDedupedGetCache()
    }

    const run = async () => {
      setLoading(true)
      clearErrorAlert()

      const shouldLoadCategoryDetail =
        refreshAfterPay
        || !category
        || category.chargeType === undefined

      if (shouldLoadCategoryDetail) {
        try {
          const catResult = await fetchQuestionCategoryDetail(categoryId, {
            skipAuth: !hasUserSession(),
          })
          if (active && catResult?.data) {
            const cid = getCategoryRecordId(catResult.data)
            setCategory({ ...catResult.data, id: cid ?? catResult.data.id })
          }
        } catch {
          /* 科目详情失败时仍刷新试卷列表 */
        }
      }

      const query = buildPaperPageQuery({
        pageNo: 1,
        pageSize,
        name,
        categoryId,
      })

      try {
        const result = await fetchPaperPageByQuery(query, {
          skipAuth: !hasUserSession(),
          force: refreshAfterPay,
        })
        if (!active) return
        const paperList = result.data?.list || []
        setPapers(paperList)
        setTotal(result.data?.total || 0)
        setPageNo(1)
        if (hasUserSession() && paperList.length > 0) {
          await loadRecordsForPapers(paperList)
        } else if (!active) {
          return
        } else {
          setRecordByPaperId({})
        }
      } catch (err) {
        if (!active) return
        if (!hasUserSession() && isAuthRelatedError(err.message)) {
          setPapers([])
          setTotal(0)
          setRecordByPaperId({})
        } else if (!isAuthRelatedError(err.message)) {
          showErrorAlert(err.message || '获取试卷列表失败', () => fetchPaperList(1))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    run()
    return () => {
      active = false
    }
  }, [categoryId])

  useEffect(() => {
    if (!loggedIn) {
      setRecordByPaperId({})
      return
    }
    if (papers.length > 0) {
      loadRecordsForPapers(papers)
    }
  }, [loggedIn])

  const handleSearch = (e) => {
    e.preventDefault()
    fetchPaperList(1)
  }

  const handleBuyCategory = async () => {
    if (!requireLogin()) return
    if (!categoryId) return

    clearErrorAlert()
    setActionCategoryId(categoryId)

    try {
      const result = await createExamOrder({
        goodsType: GOODS_TYPE_CATEGORY,
        goodsId: Number(categoryId),
        clientType: CLIENT_TYPE,
        durationMonths,
      })
      const order = result.data
      if (!order?.payOrderId) {
        throw new Error('创建订单失败，未返回支付单编号')
      }
      navigate(`/main/pay?payOrderId=${order.payOrderId}&autoPay=1&categoryId=${encodeURIComponent(String(categoryId))}`, {
        state: {
          order,
          goodsType: 'category',
          categoryId,
          durationMonths,
          categoryName: category?.name || category?.categoryName,
        },
      })
    } catch (err) {
      showErrorAlert(err.message || '创建订单失败')
    } finally {
      setActionCategoryId(null)
    }
  }

  const handleStartExam = async (paper, e) => {
    e.stopPropagation()
    if (!requireLogin()) return
    setActionPaperId(paper.id)
    try {
      const result = await apiRequest('exam/record/start-exam', {
        method: 'POST',
        body: { paperId: paper.id, clientType: CLIENT_TYPE },
      })
      navigate(`/exam/record?recordId=${result.data}`)
    } catch (err) {
      showErrorAlert(err.message || '开始做题失败')
    } finally {
      setActionPaperId(null)
    }
  }

  const handleViewRecord = (e) => {
    e.stopPropagation()
    if (!requireLogin()) return
    navigate('/main/records')
  }

  const categoryTitle =
    category?.name || category?.categoryName || searchParams.get('categoryName') || '试卷列表'

  const categoryNeedsPay =
    category
    && isChargeTypePaid(category.chargeType)
    && category.purchased !== true
    && !isCategoryEntitled(category)

  const categoryDisplayPrice = category
    ? getCategoryPriceByDuration(category, durationMonths)
    : 0

  const categoryPayLoading =
    actionCategoryId != null
    && categoryId != null
    && String(actionCategoryId) === String(categoryId)

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const renderActionButton = (paper) => {
    const actionType = getPaperActionType(paper, category)
    const isLoading = actionPaperId === paper.id
    const hasRecord = Boolean(recordByPaperId[paper.id])
    const canExam = actionType === 'free_exam' || actionType === 'exam'

    if (canExam && hasRecord) {
      return (
        <div className="paper-action-group">
          <button type="button" className="paper-action-btn secondary" disabled={isLoading} onClick={handleViewRecord}>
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
        <button type="button" className="paper-action-btn primary" disabled={isLoading} onClick={(e) => handleStartExam(paper, e)}>
          {isLoading ? '处理中...' : '免费做题'}
        </button>
      )
    }

    if (actionType === 'exam') {
      return (
        <button type="button" className="paper-action-btn primary" disabled={isLoading} onClick={(e) => handleStartExam(paper, e)}>
          {isLoading ? '处理中...' : '立即做题'}
        </button>
      )
    }

    return null
  }

  return (
    <div className="paper-list-tab">
      <header className="paper-list-hero">
        <button type="button" className="paper-list-back" onClick={() => navigate('/main')}>
          ←
        </button>
        <div className="paper-list-hero-main">
          <h1>{categoryTitle}</h1>
          <p className="paper-list-hero-desc">
            {!loading && total > 0 ? `共 ${total} 份试卷` : '练习与考试'}
          </p>
        </div>
      </header>

      {categoryNeedsPay && (
        <div className="category-pay-banner">
          <div className="category-pay-text">
            <strong>本科目为付费题库（按时长）</strong>
            <span>开通后可练习本科目下试卷</span>
          </div>
          <p className="duration-plans-label">选择开通时长</p>
          <div className="duration-plans" role="group" aria-label="选择开通套餐">
            {CATEGORY_DURATION_PLANS.map((plan) => (
              <button
                key={plan.months}
                type="button"
                className={`duration-plan-card${durationMonths === plan.months ? ' active' : ''}`}
                onClick={() => setDurationMonths(plan.months)}
              >
                <span className="duration-plan-name">{plan.label}</span>
                <span className="duration-plan-sub">{plan.subtitle}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="category-pay-btn category-pay-btn-block"
            disabled={categoryPayLoading}
            onClick={handleBuyCategory}
          >
            {categoryPayLoading
              ? '处理中...'
              : `立即开通${getCategoryDurationLabel(durationMonths)} ¥${categoryDisplayPrice}`}
          </button>
        </div>
      )}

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

      {loading && (
        <div className="tab-status">
          <div className="spinner" />
          <p>加载中...</p>
        </div>
      )}

      {!loading && papers.length === 0 && (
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
                  {isChargeTypeFree(paper.chargeType) ? (
                    <span className="tag free">免费</span>
                  ) : (
                    <span className="tag paid">付费 ¥{paper.price ?? 0}</span>
                  )}
                  {isChargeTypePaid(paper.chargeType) && paper.purchased === true && (
                    <span className="tag ok">已开通</span>
                  )}
                  {isChargeTypePaid(paper.chargeType)
                    && paper.purchased !== true
                    && category
                    && isCategoryEntitled(category) && (
                    <span className="tag ok">科目已开通</span>
                  )}
                  {isChargeTypePaid(paper.chargeType) && paper.purchased !== true && !canUsePaper(paper, category) && (
                    <span className="tag muted">未开通</span>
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

      <AlertDialog
        open={!!errorAlert}
        title="提示"
        message={errorAlert?.message}
        confirmText="知道了"
        retryText={errorAlert?.retry ? '重试' : undefined}
        onRetry={errorAlert?.retry}
        onClose={clearErrorAlert}
      />
    </div>
  )
}

export default PaperListTab