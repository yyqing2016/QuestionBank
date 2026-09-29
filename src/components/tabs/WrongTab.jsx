import { useEffect, useState } from 'react'
import { hasUserSession } from '../../utils/auth'
import { fetchWrongQuestionAnswer, fetchWrongQuestionPage } from '../../utils/wrongQuestion'
import '../../styles/WrongTab.css'

const QUESTION_TYPE_MAP = {
  1: '单选题',
  2: '多选题',
  3: '判断题',
  4: '填空题',
  5: '简答题',
  6: '资料分析',
  7: '写作题',
}

const DIFFICULTY_MAP = {
  1: '简单',
  2: '中等',
  3: '困难',
}

function formatDateTime(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function isAuthRelatedError(message) {
  return /未登录|登录|401|token|Token/i.test(message || '')
}

function isChoiceQuestion(type) {
  return type === 1 || type === 2 || type === 3
}

function parseMultiAnswer(value) {
  if (!value) return []
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

function getAnswerKeySet(value, isMulti) {
  if (isMulti) return new Set(parseMultiAnswer(value))
  return value ? new Set([value]) : new Set()
}

function getQuestionType(item, detail) {
  return detail?.type ?? item.questionType
}

function renderContent(content, contentType) {
  if (!content) return null
  if (contentType === 1) {
    return <img src={content} alt="" className="wrong-content-image" />
  }
  return <span>{content}</span>
}

function WrongTab() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [questions, setQuestions] = useState([])
  const [total, setTotal] = useState(0)
  const [pageNo, setPageNo] = useState(1)
  const [expandedId, setExpandedId] = useState(null)
  const [answerCache, setAnswerCache] = useState({})
  const [answerErrors, setAnswerErrors] = useState({})
  const [loadingAnswerId, setLoadingAnswerId] = useState(null)
  const pageSize = 10

  const fetchQuestions = async (page = 1) => {
    setLoading(true)
    setError('')
    setExpandedId(null)

    try {
      const result = await fetchWrongQuestionPage({
        pageNo: page,
        pageSize,
        skipAuth: !hasUserSession(),
      })
      setQuestions(result.data?.list || [])
      setTotal(result.data?.total || 0)
      setPageNo(page)
    } catch (err) {
      if (!isAuthRelatedError(err.message)) {
        setError(err.message || '获取错题集失败')
      }
      setQuestions([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }

  const loadAnswer = async (questionId) => {
    if (answerCache[questionId] || loadingAnswerId === questionId) return

    setLoadingAnswerId(questionId)
    setAnswerErrors((prev) => {
      const next = { ...prev }
      delete next[questionId]
      return next
    })

    try {
      const result = await fetchWrongQuestionAnswer(questionId, {
        skipAuth: !hasUserSession(),
      })
      setAnswerCache((prev) => ({ ...prev, [questionId]: result.data }))
    } catch (err) {
      if (!isAuthRelatedError(err.message)) {
        setAnswerErrors((prev) => ({
          ...prev,
          [questionId]: err.message || '获取答案解析失败',
        }))
      }
    } finally {
      setLoadingAnswerId(null)
    }
  }

  const handleCardClick = (item) => {
    const questionId = item.questionId
    if (expandedId === questionId) {
      setExpandedId(null)
      return
    }

    setExpandedId(questionId)
    loadAnswer(questionId)
  }

  useEffect(() => {
    fetchQuestions(1)
  }, [])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const renderOptions = (detail) => {
    const options = [...(detail.options || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    const isMulti = detail.type === 2
    const correctKeys = getAnswerKeySet(detail.answer, isMulti)

    return (
      <div className="wrong-option-list">
        {options.map((option) => {
          const isCorrect = correctKeys.has(option.optionKey)
          return (
            <div
              key={option.id || option.optionKey}
              className={`wrong-option-item${isCorrect ? ' correct' : ''}`}
            >
              <span className="wrong-option-key">{option.optionKey}</span>
              <span className="wrong-option-content">
                {renderContent(option.content, option.contentType)}
              </span>
              {isCorrect && <span className="wrong-option-tag">正确答案</span>}
            </div>
          )
        })}
      </div>
    )
  }

  const renderAnswerDetail = (item) => {
    const questionId = item.questionId
    const detail = answerCache[questionId]
    const answerError = answerErrors[questionId]

    if (loadingAnswerId === questionId) {
      return <p className="wrong-detail-loading">加载题目详情中...</p>
    }

    if (answerError) {
      return (
        <div className="wrong-detail-error">
          <p>{answerError}</p>
          <button type="button" onClick={(e) => { e.stopPropagation(); loadAnswer(questionId) }}>
            重试
          </button>
        </div>
      )
    }

    if (!detail) return null

    const questionType = getQuestionType(item, detail)

    return (
      <div className="wrong-detail">
        {detail.maxScore != null && (
          <p className="wrong-detail-score">{detail.maxScore} 分</p>
        )}

        {isChoiceQuestion(questionType) ? (
          renderOptions(detail)
        ) : (
          <div className="wrong-detail-row">
            <span className="wrong-detail-label">正确答案</span>
            <span className="wrong-detail-value answer">{detail.answer || '-'}</span>
          </div>
        )}

        {isChoiceQuestion(questionType) && detail.answer && (
          <div className="wrong-detail-summary">
            正确答案：<strong>{detail.answer}</strong>
          </div>
        )}

        {detail.analysis && (
          <div className="wrong-detail-analysis">
            <p className="wrong-detail-label">解析</p>
            <div className="wrong-detail-analysis-body">
              {renderContent(detail.analysis, detail.analysisType)}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="wrong-tab">
      <header className="wrong-tab-hero">
        <div className="wrong-tab-hero-main">
          <span className="wrong-tab-hero-icon" aria-hidden="true">📕</span>
          <div className="wrong-tab-hero-text">
            <h1>错题集</h1>
            <p className="wrong-tab-hero-desc">
              {!loading && total > 0 ? `已收录 ${total} 道错题，点击查看解析` : '查漏补缺，温故知新'}
            </p>
          </div>
        </div>
        {!loading && total > 0 && (
          <div className="wrong-tab-hero-badge">
            <span className="wrong-tab-hero-badge-num">{total}</span>
            <span className="wrong-tab-hero-badge-label">题</span>
          </div>
        )}
      </header>

      {loading && (
        <div className="tab-status">
          <div className="spinner" />
          <p>加载中...</p>
        </div>
      )}

      {error && !loading && (
        <div className="tab-error">
          <p>{error}</p>
          <button type="button" onClick={() => fetchQuestions(pageNo)}>重试</button>
        </div>
      )}

      {!loading && !error && questions.length === 0 && (
        <div className="tab-empty">暂无错题，继续保持！</div>
      )}

      {!loading && questions.length > 0 && (
        <ul className="wrong-list">
          {questions.map((item) => {
            const isExpanded = expandedId === item.questionId
            const detail = answerCache[item.questionId]
            const questionType = getQuestionType(item, detail)
            const displayContent = (isExpanded && detail?.content) ? detail.content : item.content

            return (
              <li
                key={item.questionId}
                className={`wrong-card clickable${isExpanded ? ' expanded' : ''}`}
                onClick={() => handleCardClick(item)}
              >
                <div className="wrong-card-head">
                  <span className="wrong-type">
                    {QUESTION_TYPE_MAP[questionType] || '题目'}
                  </span>
                  {(detail?.difficulty ?? item.difficulty) != null && (
                    <span className="wrong-difficulty">
                      {DIFFICULTY_MAP[detail?.difficulty ?? item.difficulty]
                        ?? `难度 ${detail?.difficulty ?? item.difficulty}`}
                    </span>
                  )}
                  <span className="wrong-count">错 {item.wrongCount ?? 0} 次</span>
                </div>
                <div className="wrong-content">{displayContent || '（无题干）'}</div>
                <div className="wrong-footer">
                  <span>最近做错 {formatDateTime(item.wrongLatestTime)}</span>
                  <span className="wrong-expand-hint">{isExpanded ? '收起' : '查看解析'}</span>
                </div>
                {isExpanded && renderAnswerDetail(item)}
              </li>
            )
          })}
        </ul>
      )}

      {!loading && total > pageSize && (
        <div className="tab-pagination">
          <button type="button" disabled={pageNo <= 1} onClick={() => fetchQuestions(pageNo - 1)}>
            上一页
          </button>
          <span>{pageNo} / {totalPages}</span>
          <button type="button" disabled={pageNo >= totalPages} onClick={() => fetchQuestions(pageNo + 1)}>
            下一页
          </button>
        </div>
      )}
    </div>
  )
}

export default WrongTab
