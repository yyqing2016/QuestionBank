import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CLIENT_TYPE } from '../config/api'
import { useAuth } from '../contexts/AuthContext'
import ConfirmDialog from './ConfirmDialog'
import {
  fetchExamRecordDetail,
  saveQuestionAnswer,
  submitExamRecord,
} from '../utils/examRecord'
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

function ChevronIcon({ direction = 'left' }) {
  return (
    <svg
      className={`nav-chevron${direction === 'right' ? ' right' : ''}`}
      viewBox="0 0 10 22"
      aria-hidden="true"
    >
      <path d="M8 2 2 11 8 20" />
    </svg>
  )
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

function formatDuration(seconds) {
  if (seconds == null) return '-'
  if (seconds < 60) return `${seconds} 秒`
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return secs > 0 ? `${mins} 分 ${secs} 秒` : `${mins} 分钟`
}

function getScorePercent(score, totalScore) {
  if (score == null || !totalScore) return 0
  return Math.min(100, Math.round((score / totalScore) * 100))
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

function getAnswerKeySet(value, isMulti) {
  if (isMulti) return new Set(parseMultiAnswer(value))
  return value ? new Set([value]) : new Set()
}

function getQuestionUserAnswer(question, answers) {
  return answers[question.answerId] || question.userAnswer || ''
}

function isQuestionUnanswered(question, answers) {
  return !getQuestionUserAnswer(question, answers).trim()
}

function isCompletedRecord(status) {
  return status === 3
}

function sortQuestions(list) {
  return [...(list || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
}

function findQuestionIndexByLastId(questions, lastQuestionId) {
  if (lastQuestionId == null || lastQuestionId === '') return -1
  const target = String(lastQuestionId)
  return sortQuestions(questions).findIndex(
    (q) =>
      String(q.questionId) === target
      || String(q.id) === target
      || String(q.answerId) === target,
  )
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
  const [reviewFilter, setReviewFilter] = useState('')
  const [confirmDialog, setConfirmDialog] = useState(null)
  const questionStartTimeRef = useRef(Date.now())
  const resumePromptedRef = useRef(null)

  const questions = useMemo(() => {
    const list = detail?.questions || []
    return [...list].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  }, [detail])

  const currentQuestion = questions[currentIndex]
  const isAnswering = detail?.status === 0
  const isReviewMode = isCompletedRecord(detail?.status)
  const answeredCount = questions.filter((q) => answers[q.answerId]).length

  const filteredReviewQuestions = useMemo(() => {
    return questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => {
        if (reviewFilter === 'correct') return question.correct === true
        if (reviewFilter === 'wrong') return question.correct === false
        if (reviewFilter === 'unanswered') return isQuestionUnanswered(question, answers)
        return true
      })
  }, [questions, reviewFilter, answers])

  const syncAnswersFromDetail = useCallback((data) => {
    const next = {}
    ;(data?.questions || []).forEach((question) => {
      if (question.answerId && question.userAnswer) {
        next[question.answerId] = question.userAnswer
      }
    })
    setAnswers(next)
  }, [])

  const promptResumeFromLastQuestion = useCallback((recordData, activeRecordId) => {
    if (!recordData || recordData.status !== 0) return
    const lastQuestionId = recordData.lastQuestionId
    if (lastQuestionId == null || lastQuestionId === '') return
    if (resumePromptedRef.current === String(activeRecordId)) return

    const targetIndex = findQuestionIndexByLastId(recordData.questions, lastQuestionId)
    if (targetIndex <= 0) return

    resumePromptedRef.current = String(activeRecordId)
    const questionNo = targetIndex + 1
    setConfirmDialog({
      title: '继续作答',
      message: `检测到您有未完成的答题进度，是否从第 ${questionNo} 题继续作答？`,
      confirmText: '从上次继续',
      cancelText: '从头开始',
      variant: 'primary',
      onConfirm: () => setCurrentIndex(targetIndex),
      onCancel: () => setCurrentIndex(0),
    })
  }, [])

  const loadRecordDetail = useCallback(async (id, { force = false, offerResume = false } = {}) => {
    const result = await fetchExamRecordDetail(id, { force })
    setDetail(result.data)
    syncAnswersFromDetail(result.data)
    if (offerResume) {
      promptResumeFromLastQuestion(result.data, id)
    }
    return result.data
  }, [syncAnswersFromDetail, promptResumeFromLastQuestion])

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
    } catch (err) {
      setError(err.message || '开始考试失败')
    } finally {
      setStarting(false)
      setLoading(false)
    }
  }, [navigate, paperId])

  useEffect(() => {
    if (!loggedIn) {
      openLogin()
      return undefined
    }

    let active = true

    const init = async () => {
      setLoading(true)
      setError('')
      try {
        if (recordId) {
          const result = await fetchExamRecordDetail(recordId)
          if (!active) return
          setDetail(result.data)
          syncAnswersFromDetail(result.data)
          promptResumeFromLastQuestion(result.data, recordId)
        } else if (paperId) {
          await startExamAndLoad()
          return
        } else {
          throw new Error('缺少作答记录或试卷参数')
        }
      } catch (err) {
        if (!active) return
        setError(err.message || '加载失败')
      } finally {
        if (active) setLoading(false)
      }
    }

    init()
    return () => {
      active = false
    }
  }, [recordId, paperId, loggedIn, openLogin, startExamAndLoad, syncAnswersFromDetail, promptResumeFromLastQuestion])

  useEffect(() => {
    resumePromptedRef.current = null
    setCurrentIndex(0)
  }, [recordId])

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

  useEffect(() => {
    setReviewFilter('')
  }, [recordId, detail?.id])

  const getQuestionDuration = () => {
    const seconds = Math.floor((Date.now() - questionStartTimeRef.current) / 1000)
    return Math.max(seconds, 1)
  }

  const saveAnswer = async (question, userAnswer, { autoNext = false } = {}) => {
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
      if (!autoNext) {
        setSaveMessage('答案已保存')
        window.setTimeout(() => setSaveMessage(''), 1500)
      }

      if (autoNext) {
        window.setTimeout(() => {
          setCurrentIndex((index) => Math.min(index + 1, questions.length - 1))
        }, 280)
      }
    } catch (err) {
      setError(err.message || '保存答案失败')
    } finally {
      setSavingAnswerId(null)
    }
  }

  const handleSingleSelect = (question, optionKey) => {
    const isAutoNextType = question.type === 1 || question.type === 3
    const shouldAutoNext = isAutoNextType
      && currentIndex < questions.length - 1
      && answers[question.answerId] !== optionKey

    saveAnswer(question, optionKey, { autoNext: shouldAutoNext })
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

  const handleBack = () => {
    if (!isAnswering) {
      navigate('/main')
      return
    }

    const unanswered = questions.length - answeredCount
    setConfirmDialog({
      title: '离开考试',
      message: unanswered > 0
        ? `试卷尚未提交，还有 ${unanswered} 题未作答，确定要离开吗？`
        : '试卷尚未提交，确定要离开吗？',
      confirmText: '确定离开',
      cancelText: '继续作答',
      variant: 'danger',
      onConfirm: () => navigate('/main'),
    })
  }

  const handleSubmit = () => {
    if (!recordId || !isAnswering) return

    const unanswered = questions.length - answeredCount
    setConfirmDialog({
      title: '确认交卷',
      message: unanswered > 0
        ? `还有 ${unanswered} 题未作答，确认交卷吗？`
        : '确认交卷吗？',
      confirmText: '确认交卷',
      cancelText: '继续作答',
      variant: 'primary',
      onConfirm: doSubmit,
    })
  }

  const doSubmit = async () => {
    if (!recordId || !isAnswering) return

    setSubmitting(true)
    setError('')
    setSubmitMessage('')
    try {
      const result = await submitExamRecord(recordId)
      if (result.data !== true && result.data !== 'true') {
        throw new Error(result.msg || '交卷失败')
      }
      const latest = await loadRecordDetail(recordId, { force: true })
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

  const renderReviewOptions = (question) => {
    const options = [...(question.options || [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    const userAnswer = getQuestionUserAnswer(question, answers)
    const standardAnswer = question.standardAnswer || ''
    const isMulti = question.type === 2
    const userKeys = getAnswerKeySet(userAnswer, isMulti)
    const correctKeys = getAnswerKeySet(standardAnswer, isMulti)

    return options.map((option) => {
      const isUser = userKeys.has(option.optionKey)
      const isCorrect = correctKeys.has(option.optionKey)
      let stateClass = ''
      if (isUser && isCorrect) stateClass = ' user-correct'
      else if (isUser) stateClass = ' user-wrong'
      else if (isCorrect) stateClass = ' correct-answer'

      return (
        <div
          key={option.id || option.optionKey}
          className={`option-item review${stateClass}`}
        >
          <span className="option-key">{option.optionKey}</span>
          <span className="option-content">
            {renderContent(option.content, option.contentType)}
          </span>
          {isUser && <span className="option-tag user">你的选择</span>}
          {isCorrect && <span className="option-tag correct">正确答案</span>}
        </div>
      )
    })
  }

  const renderReviewQuestion = (question, index) => {
    const userAnswer = getQuestionUserAnswer(question, answers)
    const isCorrect = question.correct === true
    const isWrong = question.correct === false

    return (
      <div key={question.answerId || question.questionId} className="question-card review-card">
        <div className="question-head">
          <span className="question-index">第 {index + 1} 题</span>
          <span className="question-type">
            {QUESTION_TYPE_MAP[question.type] || '题目'}
          </span>
          <span className="question-score">
            {question.score ?? 0} / {question.maxScore ?? 0} 分
          </span>
          {isCorrect && <span className="review-badge correct">答对</span>}
          {isWrong && <span className="review-badge wrong">答错</span>}
        </div>

        <div className="question-content">
          {renderContent(question.content, 0)}
        </div>

        {isChoiceQuestion(question.type) ? (
          <div className="option-list">{renderReviewOptions(question)}</div>
        ) : (
          <div className="review-answer-block">
            <div className="review-row">
              <span className="review-label">你的答案</span>
              <div className={`review-value${isWrong ? ' wrong' : ''}${isCorrect ? ' correct' : ''}`}>
                {userAnswer || '未作答'}
              </div>
            </div>
            {question.standardAnswer && (
              <div className="review-row">
                <span className="review-label">正确答案</span>
                <div className="review-value highlight">{question.standardAnswer}</div>
              </div>
            )}
          </div>
        )}

        {isChoiceQuestion(question.type) && (
          <div className="review-answer-summary">
            <span>你的答案：<strong>{userAnswer || '未作答'}</strong></span>
            {question.standardAnswer && (
              <span>正确答案：<strong>{question.standardAnswer}</strong></span>
            )}
          </div>
        )}

        {question.analysis && (
          <div className="review-analysis">
            <p className="review-analysis-title">解析</p>
            <div className="review-analysis-body">
              {renderContent(question.analysis, question.analysisType ?? 0)}
            </div>
          </div>
        )}
      </div>
    )
  }

  const renderResultCard = () => {
    const totalQuestions = detail.questionCount ?? questions.length
    const correctCount = detail.correctCount ?? 0
    const scorePercent = getScorePercent(detail.score, detail.totalScore)
    const passLineKnown = detail.passScore != null && detail.totalScore
    const passPercent = passLineKnown
      ? Math.min(100, Math.round((detail.passScore / detail.totalScore) * 100))
      : 60
    const passed = detail.passed === true
    const failed = detail.passed === false

    return (
      <div className={`result-card${passed ? ' passed' : ''}${failed ? ' failed' : ''}`}>
        <div className="result-card-hero">
          <span className="result-status-pill">
            {RECORD_STATUS_MAP[detail.status] ?? detail.status}
          </span>
          {detail.passed != null && (
            <span className={`result-pass-pill${passed ? ' pass' : ' fail'}`}>
              {passed ? '及格' : '未及格'}
            </span>
          )}

          {detail.score != null && (
            <div
              className="result-score-ring"
              style={{ '--progress': `${scorePercent}%`, '--pass-line': `${passPercent}%` }}
            >
              <div className="result-score-inner">
                <span className="result-score-value">{detail.score}</span>
                <span className="result-score-total">/ {detail.totalScore ?? '-'}</span>
              </div>
            </div>
          )}

          <p className="result-score-caption">考试得分</p>
          {passLineKnown && (
            <p className="result-pass-line">及格线 {detail.passScore} 分</p>
          )}
        </div>

        <div className="result-stats">
          <div className="result-stat">
            <span className="result-stat-value">{correctCount}</span>
            <span className="result-stat-label">答对</span>
          </div>
          <div className="result-stat-divider" />
          <div className="result-stat">
            <span className="result-stat-value">{totalQuestions}</span>
            <span className="result-stat-label">总题数</span>
          </div>
          <div className="result-stat-divider" />
          <div className="result-stat">
            <span className="result-stat-value">
              {totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0}%
            </span>
            <span className="result-stat-label">正确率</span>
          </div>
          <div className="result-stat-divider" />
          <div className="result-stat">
            <span className="result-stat-value sm">{formatDuration(detail.duration)}</span>
            <span className="result-stat-label">用时</span>
          </div>
        </div>

        <button
          type="button"
          className="result-back-btn"
          onClick={() => navigate('/main/records')}
        >
          返回答题记录
        </button>
      </div>
    )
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
        <header className="record-hero">
          <button type="button" className="record-back-btn" onClick={() => navigate('/main')}>
            ←
          </button>
          <div className="record-hero-main">
            <h1>开始做题</h1>
          </div>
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
      <header className="record-hero">
        <button type="button" className="record-back-btn" onClick={handleBack}>
          ←
        </button>
        <div className="record-hero-main">
          <h1>{detail?.title || '开始做题'}</h1>
          {detail && (
            <p className="record-meta">
              {RECORD_STATUS_MAP[detail.status] ?? '作答中'}
            </p>
          )}
        </div>
        {isAnswering && remainTime && (
          <div className="record-timer">
            <span className="record-timer-label">剩余</span>
            <span className="record-timer-value">{remainTime}</span>
          </div>
        )}
      </header>

      {(loading || starting) && <p className="record-hint">加载中...</p>}
      {error && <p className="record-error">{error}</p>}
      {saveMessage && (
        <p className="record-save-tip" role="status" aria-live="polite">{saveMessage}</p>
      )}
      {submitMessage && (
        <p className="record-submit-tip" role="status" aria-live="polite">{submitMessage}</p>
      )}

      {!loading && !starting && detail && !isAnswering && (
        <>
          {renderResultCard()}

          {isReviewMode && questions.length > 0 && (
            <div className="review-question-list">
              <div className="review-section-header">
                <h2 className="review-section-title">题目回顾</h2>
                <span className="review-section-count">
                  {reviewFilter ? `${filteredReviewQuestions.length} / ${questions.length} 题` : `共 ${questions.length} 题`}
                </span>
              </div>

              <div className="review-filter-tabs">
                {[
                  { value: '', label: '全部' },
                  { value: 'correct', label: '答对' },
                  { value: 'wrong', label: '答错' },
                  { value: 'unanswered', label: '未答' },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={reviewFilter === item.value ? 'active' : ''}
                    onClick={() => setReviewFilter(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {filteredReviewQuestions.length === 0 && (
                <div className="review-empty">暂无符合条件的题目</div>
              )}

              {filteredReviewQuestions.map(({ question, index }) => (
                renderReviewQuestion(question, index)
              ))}
            </div>
          )}
        </>
      )}

      {!loading && !starting && detail && isAnswering && (
        <>
          <div className="record-summary">
            <div className="summary-item">
              <span className="summary-value">{detail.questionCount ?? questions.length}</span>
              <span className="summary-label">总题数</span>
            </div>
            <div className="summary-divider" />
            <div className="summary-item">
              <span className="summary-value highlight">{answeredCount}</span>
              <span className="summary-label">已答</span>
            </div>
            <div className="summary-divider" />
            <div className="summary-item">
              <span className="summary-value">{detail.passScore ?? '-'}</span>
              <span className="summary-label">及格分</span>
            </div>
          </div>

          <div className="record-progress">
            <div
              className="record-progress-bar"
              style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
            />
          </div>

          {currentQuestion && (
            <div className="question-stage">
              <button
                type="button"
                className="nav-icon-btn"
                disabled={currentIndex <= 0}
                aria-label="上一题"
                onClick={() => setCurrentIndex((index) => index - 1)}
              >
                <ChevronIcon direction="left" />
              </button>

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
              </div>

              <button
                type="button"
                className="nav-icon-btn"
                disabled={currentIndex >= questions.length - 1}
                aria-label="下一题"
                onClick={() => setCurrentIndex((index) => index + 1)}
              >
                <ChevronIcon direction="right" />
              </button>
            </div>
          )}

          <div className="submit-btn-area">
            {currentIndex >= questions.length - 1 && (
              <button
                type="button"
                className="submit-btn"
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting ? '交卷中...' : '交卷'}
              </button>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!confirmDialog}
        title={confirmDialog?.title}
        message={confirmDialog?.message}
        confirmText={confirmDialog?.confirmText}
        cancelText={confirmDialog?.cancelText}
        variant={confirmDialog?.variant}
        onConfirm={() => {
          confirmDialog?.onConfirm?.()
          setConfirmDialog(null)
        }}
        onCancel={() => {
          confirmDialog?.onCancel?.()
          setConfirmDialog(null)
        }}
      />
    </div>
  )
}

export default ExamRecordPage
