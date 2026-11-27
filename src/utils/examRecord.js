import {
  EXAM_RECORD_ANSWER_URL,
  EXAM_RECORD_PAGE_URL,
  EXAM_RECORD_SUBMIT_URL,
} from '../config/api'
import { apiRequest } from './request'
import { dedupedGetRequest } from './requestDedupe'

/**
 * 作答记录详情 GET /app-api/exam/record/get-detail?recordId=
 */
export async function fetchExamRecordDetail(recordId, { force = false } = {}) {
  const id = encodeURIComponent(recordId)
  const cacheKey = `record-detail:${recordId}`

  const load = async () => {
    console.log('========== 作答记录详情 ==========')
    console.log('recordId:', recordId)
    const result = await apiRequest(`exam/record/get-detail?recordId=${id}`)
    console.log('作答记录详情响应:', JSON.stringify(result, null, 2))
    return result
  }

  if (force) {
    return load()
  }

  return dedupedGetRequest(cacheKey, load)
}

/**
 * 获得我的作答记录分页
 * GET /app-api/exam/record/page
 */
export async function fetchExamRecordPage({ pageNo = 1, pageSize = 10, recordType, status } = {}) {
  const params = new URLSearchParams({
    pageNo: String(pageNo),
    pageSize: String(pageSize),
  })
  if (recordType !== '' && recordType !== undefined) {
    params.set('recordType', String(recordType))
  }
  if (status !== '' && status !== undefined) {
    params.set('status', String(status))
  }

  const query = params.toString()
  const cacheKey = `record-page:${query}`

  return dedupedGetRequest(cacheKey, async () => {
    console.log('========== 作答记录分页接口请求 ==========')
    console.log('URL:', `${EXAM_RECORD_PAGE_URL}?${query}`)
    console.log('Method: GET')
    console.log('==========================================')

    const result = await apiRequest(`exam/record/page?${query}`)
    console.log('作答记录分页响应:', JSON.stringify(result, null, 2))
    return result
  })
}

function isNewerRecord(next, current) {
  if (!current) return true
  const nextTime = new Date(next.startTime || 0).getTime()
  const currentTime = new Date(current.startTime || 0).getTime()
  if (nextTime !== currentTime) return nextTime > currentTime
  return (next.id ?? 0) > (current.id ?? 0)
}

/**
 * 按 paperId 聚合最新作答记录（用于试卷列表关联展示）
 */
export function buildLatestRecordByPaperId(records, paperIds) {
  const idSet = paperIds ? new Set(paperIds) : null
  const map = {}

  for (const record of records || []) {
    const paperId = record.paperId
    if (!paperId || (idSet && !idSet.has(paperId))) continue
    if (isNewerRecord(record, map[paperId])) {
      map[paperId] = record
    }
  }

  return map
}

/**
 * 保存单题答案
 * PUT /app-api/exam/record/answer?recordId=xxx
 */
export async function saveQuestionAnswer(recordId, { answerId, userAnswer, duration }) {
  const url = `exam/record/answer?recordId=${recordId}`
  const body = {
    answerId,
    userAnswer: userAnswer ?? '',
  }

  if (duration !== undefined && duration !== null) {
    body.duration = duration
  }

  console.log('========== 保存单题答案接口请求 ==========')
  console.log('URL:', `${EXAM_RECORD_ANSWER_URL}?recordId=${recordId}`)
  console.log('Method: PUT')
  console.log('Body:', JSON.stringify(body, null, 2))
  console.log('==========================================')

  const result = await apiRequest(url, {
    method: 'PUT',
    body,
  })

  console.log('保存单题答案响应:', JSON.stringify(result, null, 2))
  return result
}

/**
 * 提交整张试卷或练习
 * PUT /app-api/exam/record/submit?recordId=xxx
 */
export async function submitExamRecord(recordId) {
  const url = `exam/record/submit?recordId=${recordId}`

  console.log('========== 提交整张试卷接口请求 ==========')
  console.log('URL:', `${EXAM_RECORD_SUBMIT_URL}?recordId=${recordId}`)
  console.log('Method: PUT')
  console.log('==========================================')

  const result = await apiRequest(url, { method: 'PUT' })

  console.log('提交整张试卷响应:', JSON.stringify(result, null, 2))
  return result
}
