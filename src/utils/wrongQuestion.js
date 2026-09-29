import { WRONG_ANSWER_URL, WRONG_PAGE_URL } from '../config/api'
import { apiRequest } from './request'

/**
 * 获得我的错题本分页
 * GET /app-api/exam/wrong/page
 */
export async function fetchWrongQuestionPage({
  pageNo = 1,
  pageSize = 10,
  categoryId,
  skipAuth = false,
} = {}) {
  const params = new URLSearchParams({
    pageNo: String(pageNo),
    pageSize: String(pageSize),
  })
  if (categoryId !== '' && categoryId !== undefined && categoryId !== null) {
    params.set('categoryId', String(categoryId))
  }

  const query = params.toString()
  console.log('========== 错题本分页接口请求 ==========')
  console.log('URL:', `${WRONG_PAGE_URL}?${query}`)
  console.log('Method: GET')
  console.log('========================================')

  const result = await apiRequest(`exam/wrong/page?${query}`, {
    skipLoginPrompt: true,
    skipAuth,
  })
  console.log('错题本分页响应:', JSON.stringify(result, null, 2))
  return result
}

/**
 * 获得错题详情（题干、选项、正确答案、解析）
 * GET /app-api/exam/wrong/answer?questionId=
 */
export async function fetchWrongQuestionAnswer(questionId, { skipAuth = false } = {}) {
  const query = `questionId=${encodeURIComponent(questionId)}`
  console.log('========== 错题答案解析接口请求 ==========')
  console.log('URL:', `${WRONG_ANSWER_URL}?${query}`)
  console.log('Method: GET')
  console.log('==========================================')

  const result = await apiRequest(`exam/wrong/answer?${query}`, {
    skipLoginPrompt: true,
    skipAuth,
  })
  console.log('错题答案解析响应:', JSON.stringify(result, null, 2))
  return result
}
