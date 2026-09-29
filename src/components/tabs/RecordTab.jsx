import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { fetchExamRecordPage } from '../../utils/examRecord'
import '../../styles/RecordTab.css'

const RECORD_TYPE_MAP = {
  1: '练习',
  2: '考试',
}

const PRACTICE_MODE_MAP = {
  1: '顺序',
  2: '随机',
  3: '专项',
  4: '错题',
  5: '收藏',
}

const RECORD_STATUS_MAP = {
  0: '作答中',
  1: '已交卷',
  2: '待阅卷',
  3: '已完成',
  4: '已超时',
}

const STATUS_CLASS_MAP = {
  0: 'ongoing',
  1: 'submitted',
  2: 'pending',
  3: 'done',
  4: 'timeout',
}

function formatDateTime(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '-'
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  if (mins === 0) return `${secs}秒`
  return `${mins}分${secs > 0 ? `${secs}秒` : ''}`
}

function RecordTab() {
  const navigate = useNavigate()
  const { loggedIn, requireLogin, openLogin } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [records, setRecords] = useState([])
  const [total, setTotal] = useState(0)
  const [pageNo, setPageNo] = useState(1)
  const [status, setStatus] = useState('')
  const [recordType, setRecordType] = useState('')
  const pageSize = 10

  const fetchRecords = async (page = 1, filters = {}) => {
    const statusFilter = filters.status ?? status
    const recordTypeFilter = filters.recordType ?? recordType

    setLoading(true)
    setError('')

    try {
      const result = await fetchExamRecordPage({
        pageNo: page,
        pageSize,
        status: statusFilter,
        recordType: recordTypeFilter,
      })
      setRecords(result.data?.list || [])
      setTotal(result.data?.total || 0)
      setPageNo(page)
    } catch (err) {
      setError(err.message || '获取答题记录失败')
    } finally {
      setLoading(false)
    }
  }

  const handleStatusChange = (nextStatus) => {
    if (!requireLogin()) return
    setStatus(nextStatus)
    fetchRecords(1, { status: nextStatus })
  }

  const handleRecordTypeChange = (nextRecordType) => {
    if (!requireLogin()) return
    setRecordType(nextRecordType)
    fetchRecords(1, { recordType: nextRecordType })
  }

  const handleRecordClick = (record) => {
    if (!requireLogin()) return
    navigate(`/exam/record?recordId=${record.id}`)
  }

  useEffect(() => {
    if (loggedIn) {
      fetchRecords(1)
    } else {
      setLoading(false)
      setRecords([])
      setTotal(0)
    }
  }, [loggedIn])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="record-tab">
      <header className="record-tab-hero">
        <div className="record-tab-hero-main">
          <span className="record-tab-hero-icon" aria-hidden="true">📋</span>
          <div className="record-tab-hero-text">
            <h1>答题记录</h1>
            <p className="record-tab-hero-desc">
              {!loading && total > 0 ? `共 ${total} 条作答记录` : '查看历史练习与考试'}
            </p>
          </div>
        </div>
        {!loading && total > 0 && (
          <div className="record-tab-hero-badge">
            <span className="record-tab-hero-badge-num">{total}</span>
            <span className="record-tab-hero-badge-label">条</span>
          </div>
        )}
      </header>

      <div className="record-filter-tabs">
        {[
          { value: '', label: '全部类型' },
          { value: '1', label: '练习' },
          { value: '2', label: '考试' },
        ].map((item) => (
          <button
            key={item.value}
            type="button"
            className={recordType === item.value ? 'active' : ''}
            onClick={() => handleRecordTypeChange(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="record-filter-tabs">
        {[
          { value: '', label: '全部状态' },
          { value: '0', label: '作答中' },
          { value: '1', label: '已交卷' },
          { value: '2', label: '待阅卷' },
          { value: '3', label: '已完成' },
          { value: '4', label: '已超时' },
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
          <button type="button" onClick={() => fetchRecords(pageNo)}>重试</button>
        </div>
      )}

      {!loggedIn && !loading && (
        <div className="tab-empty guest-hint">
          <p>登录后可查看答题记录</p>
          <button type="button" className="guest-login-btn" onClick={openLogin}>
            立即登录
          </button>
        </div>
      )}

      {loggedIn && !loading && !error && records.length === 0 && (
        <div className="tab-empty">暂无答题记录</div>
      )}

      {loggedIn && !loading && records.length > 0 && (
        <ul className="record-list">
          {records.map((record) => {
            const statusClass = STATUS_CLASS_MAP[record.status] || 'default'
            const typeLabel = RECORD_TYPE_MAP[record.recordType] || '记录'
            const practiceLabel = record.recordType === 1 && record.practiceMode
              ? PRACTICE_MODE_MAP[record.practiceMode]
              : ''
            const showScore = record.status === 3 || record.score != null

            return (
              <li
                key={record.id}
                className="record-card clickable"
                onClick={() => handleRecordClick(record)}
              >
                <div className="record-card-head">
                  <div className="record-title">{record.title || '答题记录'}</div>
                  <div className="record-tags">
                    <span className="tag type">{typeLabel}{practiceLabel ? ` · ${practiceLabel}` : ''}</span>
                    <span className={`tag status ${statusClass}`}>
                      {RECORD_STATUS_MAP[record.status] ?? record.status}
                    </span>
                  </div>
                </div>

                <div className="record-meta">
                  <span>答题 {record.answeredCount ?? 0}/{record.questionCount ?? 0}</span>
                  {record.correctCount != null && (
                    <span>正确 {record.correctCount}</span>
                  )}
                  {showScore && (
                    <span className="record-score">
                      {record.score ?? 0}分
                      {record.totalScore != null && ` / ${record.totalScore}分`}
                    </span>
                  )}
                </div>

                <div className="record-footer">
                  <span>开始 {formatDateTime(record.startTime)}</span>
                  {record.duration != null && (
                    <span>用时 {formatDuration(record.duration)}</span>
                  )}
                  {record.status === 3 && record.passed != null && (
                    <span className={record.passed ? 'passed' : 'failed'}>
                      {record.passed ? '及格' : '未及格'}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && total > pageSize && (
        <div className="tab-pagination">
          <button type="button" disabled={pageNo <= 1} onClick={() => fetchRecords(pageNo - 1)}>
            上一页
          </button>
          <span>{pageNo} / {totalPages}</span>
          <button type="button" disabled={pageNo >= totalPages} onClick={() => fetchRecords(pageNo + 1)}>
            下一页
          </button>
        </div>
      )}
    </div>
  )
}

export default RecordTab
