import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CLIENT_TYPE } from '../config/api'
import { useAuth } from '../contexts/AuthContext'
import { saveQuestionAnswer, submitExamRecord } from '../utils/examRecord'
import { apiRequest } from '../utils/request'
import '../styles/ExamRecordPage.css'

const QUESTION_TYPE_MAP = {
  1: '单选题',
  2: '多选题',
  3: '判断题',
  4: '填空题',
  5: '简答题',
  6: '资料分析',
  7: '写作题',
}

const RECORD_STATUS_MAP = {
  0: '作答中',
  1: '已交卷',
  2: '待阅卷',
  3: '已完成',
  4: '已超时',
}

function isChoiceQuestion(type) {
  return type === 1 || type === 2 || type === 3
}

function formatRemainTime(deadlineTime) {
  if (!deadlineTime) return ''
  const remain = new Date(deadlineTime).getTime() - Date.now()
  if (remain <= 0) return '00:00:00'

  const hours = Math.floor(remain / 3600000)
  const minutes = Math.floor((remain % 3600000) / 60000)
  const seconds = Math.floor((remain % 60000) / 1000)
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

function renderContent(content, contentType) {
  if (!content) return null
  if (contentType === 1) {
    return <img src={content} alt="" className="question-image" />
  }
  return <span>{content}</span>
}

function parseMultiAnswer(value) {
  if (!value) return []
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

function ExamRecordPage() {
  const navigate = useNavigate()
  const { loggedIn, openLogin } = useAuth()
  const [searchParams] = useSearchParams()
  const recordId = searchParams.get('recordId')
  const paperId = searchParams.get('paperId')

  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [savingAnswerId, setSavingAnswerId] = useState(null)
  const [saveMessage, setSaveMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitMessage, setSubmitMessage] = useState('')
  const [remainTime, setRemainTime] = useState('')
  const questionStartTimeRef = useRef(Date.now())

  const questions = useMemo(() => {
    const list = detail?.questions || []
    return [...list].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  }, [detail])

  const currentQuestion = questions[currentIndex]
  const isAnswering = detail?.status === 0
  const answeredCount = questions.filter((q) => answers[q.answerId]).length

  const syncAnswersFromDetail = useCallback((data) => {
    const next = {}
    ;(data?.questions || []).forEach((question) => {
      if (question.answerId && question.userAnswer) {
        next[question.answerId] = question.userAnswer
      }
    })
    setAnswers(next)
  }, [])

  const loadRecordDetail = useCallback(async (id) => {
    const result = await apiRequest(`exam/record/get-detail?recordId=${id}`)
    setDetail(result.data)
    syncAnswersFromDetail(result.data)
    return result.data
  }, [syncAnswersFromDetail])

  const startExamAndLoad = useCallback(async () => {
    setStarting(true)
    setError('')
    try {
      const result = await apiRequest('exam/record/start-exam', {
        method: 'POST',
        body: { paperId: Number(paperId), clientType: CLIENT_TYPE },
      })
      const newRecordId = result.data
      navigate(`/exam/record?recordId=${newRecordId}`, { replace: true })
      await loadRecordDetail(newRecordId)
    } catch (err) {
      setError(err.message || '开始考试失败')
    } finally {
      setStarting(false)
      setLoading(false)
    }
  }, [loadRecordDetail, navigate, paperId])

  useEffect(() => {
    if (!loggedIn) {
      openLogin()
      return
    }

    const init = async () => {
      setLoading(true)
      setError('')
      try {
        if (recordId) {
          await loadRecordDetail(recordId)
        } else if (paperId) {
          await startExamAndLoad()
          return
        } else {
          throw new Error('缺少作答记录或试卷参数')
        }
      } catch (err) {
        setError(err.message || '加载失败')
      } finally {
        setLoading(false)
      }
    }

    init()
  }, [recordId, paperId, navigate, loggedIn, openLogin, loadRecordDetail, startExamAndLoad])

  useEffect(() => {
    if (!detail?.deadlineTime) return undefined

    const tick = () => setRemainTime(formatRemainTime(detail.deadlineTime))
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [detail?.deadlineTime])

  useEffect(() => {
    questionStartTimeRef.current = Date.now()
  }, [currentIndex])

  const getQuestionDuration = () => {
    const seconds = Math.floor((Date.now() - questionStartTimeRef.current) / 1000)
    return Math.max(seconds, 1)
  }

  const saveAnswer = async (question, userAnswer) => {
    if (!recordId || !question?.answerId || !isAnswering) return

    setAnswers((prev) => ({ ...prev, [question.answerId]: userAnswer }))
    setSavingAnswerId(question.answerId)
    setSaveMessage('')
    setError('')

    try {
      await saveQuestionAnswer(recordId, {
        answerId: question.answerId,
        userAnswer,
        duration: getQuestionDuration(),
      })
      setSaveMessage('答案已保存')
      window.setTimeout(() => setSaveMessage(''), 1500)
    } catch (err) {
      setError(err.message || '保存答案失败')
    } finally {
      setSavingAnswerId(null)
    }
  }

  const handleSingleSelect = (question, optionKey) => {
    saveAnswer(question, optionKey)
  }

  const handleMultiSelect = (question, optionKey) => {
    const selected = new Set(parseMultiAnswer(answers[question.answerId]))
    if (selected.has(optionKey)) {
      selected.delete(optionKey)
    } else {
      selected.add(optionKey)
    }
    const nextAnswer = [...selected].sort().join(',')
    saveAnswer(question, nextAnswer)
  }

  const handleTextAnswer = (question, value) => {
    setAnswers((prev) => ({ ...prev, [question.answerId]: value }))
  }

  const handleTextBlur = (question, value) => {
    saveAnswer(question, value ?? (answers[question.answerId] || ''))
  }

  const handleSubmit = async () => {
    if (!recordId || !isAnswering) return

    const unanswered = questions.length - answeredCount
    const confirmText = unanswered > 0
      ? `还有 ${unanswered} 题未作答，确认交卷吗？`
      : '确认交卷吗？'
    if (!window.confirm(confirmText)) return

    setSubmitting(true)
    setError('')
    setSubmitMessage('')
    try {
      const result = await submitExamRecord(recordId)
      if (result.data !== true && result.data !== 'true') {
        throw new Error(result.msg || '交卷失败')
      }
      const latest = await loadRecordDetail(recordId)
      setSubmitMessage(
        latest?.score != null
          ? `交卷成功，得分 ${latest.score} 分${latest.passed ? '，已及格' : ''}`
          : '交卷成功'
      )
    } catch (err) {
      setError(err.message || '交卷失败')
    } finally {
      setSubmitting(false)
    }
  }

  const renderOptions = (question) => {
    const options = [...(question.options || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    const currentAnswer = answers[question.answerId] || ''
    const selectedSet = new Set(parseMultiAnswer(currentAnswer))

    if (question.type === 2) {
      return options.map((option) => {
        const active = selectedSet.has(option.optionKey)
        return (
          <button
            key={option.id || option.optionKey}
            type="button"
            className={`option-item${active ? ' active' : ''}`}
            disabled={!isAnswering || savingAnswerId === question.answerId}
            onClick={() => handleMultiSelect(question, option.optionKey)}
          >
            <span className="option-key">{option.optionKey}</span>
            <span className="option-content">
              {renderContent(option.content, option.contentType)}
            </span>
          </button>
        )
      })
    }

    return options.map((option) => {
      const active = currentAnswer === option.optionKey
      return (
        <button
          key={option.id || option.optionKey}
          type="button"
          className={`option-item${active ? ' active' : ''}`}
          disabled={!isAnswering || savingAnswerId === question.answerId}
          onClick={() => handleSingleSelect(question, option.optionKey)}
        >
          <span className="option-key">{option.optionKey}</span>
          <span className="option-content">
            {renderContent(option.content, option.contentType)}
          </span>
        </button>
      )
    })
  }

  const renderAnswerInput = (question) => {
    const value = answers[question.answerId] || ''

    if (question.type === 5 || question.type === 6 || question.type === 7) {
      return (
        <textarea
          className="answer-textarea"
          value={value}
          disabled={!isAnswering}
          placeholder="请输入答案"
          onChange={(e) => handleTextAnswer(question, e.target.value)}
          onBlur={(e) => handleTextBlur(question, e.target.value)}
        />
      )
    }

    return (
      <input
        type="text"
        className="answer-input"
        value={value}
        disabled={!isAnswering}
        placeholder="请输入答案"
        onChange={(e) => handleTextAnswer(question, e.target.value)}
        onBlur={(e) => handleTextBlur(question, e.target.value)}
      />
    )
  }

  if (!loggedIn) {
    return (
      <div className="exam-record-page">
        <header className="record-header">
          <button type="button" className="back-btn" onClick={() => navigate('/main')}>
            ← 返回
          </button>
          <h1>开始做题</h1>
        </header>
        <div className="record-hint">
          <p>请先登录后继续</p>
          <button type="button" className="submit-btn" onClick={openLogin}>立即登录</button>
        </div>
      </div>
    )
  }

  return (
    <div className="exam-record-page">
      <header className="record-header">
        <button type="button" className="back-btn" onClick={() => navigate('/main')}>
          ← 返回
        </button>
        <div className="record-header-main">
          <h1>{detail?.title || '开始做题'}</h1>
          {detail && (
            <p className="record-meta">
              {RECORD_STATUS_MAP[detail.status] ?? '作答中'}
              {remainTime ? ` · 剩余 ${remainTime}` : ''}
            </p>
          )}
        </div>
      </header>

      {(loading || starting) && <p className="record-hint">加载中...</p>}
      {error && <p className="record-error">{error}</p>}
      {saveMessage && <p className="record-save-tip">{saveMessage}</p>}
      {submitMessage && <p className="record-submit-tip">{submitMessage}</p>}

      {!loading && !starting && detail && !isAnswering && (
        <div className="submit-result-card">
          <h2>交卷结果</h2>
          <p>状态：{RECORD_STATUS_MAP[detail.status] ?? detail.status}</p>
          {detail.score != null && <p>得分：{detail.score} / {detail.totalScore ?? '-'}</p>}
          {detail.passed != null && <p>{detail.passed ? '✓ 已及格' : '未及格'}</p>}
          {detail.correctCount != null && (
            <p>正确 {detail.correctCount} / {detail.questionCount ?? questions.length} 题</p>
          )}
          {detail.duration != null && <p>用时：{detail.duration} 秒</p>}
          <button type="button" className="submit-btn secondary" onClick={() => navigate('/main')}>
            返回首页
          </button>
        </div>
      )}

      {!loading && !starting && detail && isAnswering && (
        <>
          <div className="record-summary">
            <span>共 {detail.questionCount ?? questions.length} 题</span>
            <span>已答 {answeredCount} 题</span>
            <span>及格 {detail.passScore ?? '-'} 分</span>
          </div>

          {currentQuestion && (
            <div className="question-card">
              <div className="question-head">
                <span className="question-index">
                  第 {currentIndex + 1} / {questions.length} 题
                </span>
                <span className="question-type">
                  {QUESTION_TYPE_MAP[currentQuestion.type] || '题目'}
                </span>
                <span className="question-score">{currentQuestion.maxScore ?? 0} 分</span>
                {savingAnswerId === currentQuestion.answerId && (
                  <span className="question-saving">保存中...</span>
                )}
              </div>

              <div className="question-content">
                {renderContent(currentQuestion.content, 0)}
              </div>

              {isChoiceQuestion(currentQuestion.type) ? (
                <div className="option-list">{renderOptions(currentQuestion)}</div>
              ) : (
                <div className="answer-editor">{renderAnswerInput(currentQuestion)}</div>
              )}

              {!isAnswering && currentQuestion.standardAnswer && (
                <div className="answer-review">
                  <p>你的答案：{answers[currentQuestion.answerId] || '未作答'}</p>
                  <p>标准答案：{currentQuestion.standardAnswer}</p>
                  {currentQuestion.analysis && <p>解析：{currentQuestion.analysis}</p>}
                </div>
              )}
            </div>
          )}

          <div className="question-nav">
            <button
              type="button"
              className="nav-btn"
              disabled={currentIndex <= 0}
              onClick={() => setCurrentIndex((index) => index - 1)}
            >
              上一题
            </button>
            <div className="question-dots">
              {questions.map((question, index) => (
                <button
                  key={question.answerId || question.questionId}
                  type="button"
                  className={`dot${index === currentIndex ? ' active' : ''}${answers[question.answerId] ? ' done' : ''}`}
                  onClick={() => setCurrentIndex(index)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="nav-btn"
              disabled={currentIndex >= questions.length - 1}
              onClick={() => setCurrentIndex((index) => index + 1)}
            >
              下一题
            </button>
          </div>

          <button
            type="button"
            className="submit-btn"
            disabled={submitting}
            onClick={handleSubmit}
          >
            {submitting ? '交卷中...' : '交卷'}
          </button>
        </>
      )}
    </div>
  )
}

export default ExamRecordPage
