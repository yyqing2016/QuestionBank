import { EXAM_RECORD_ANSWER_URL, EXAM_RECORD_SUBMIT_URL } from '../config/api'
import { apiRequest } from './request'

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
