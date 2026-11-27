import { PAPER_PAGE_URL } from '../config/api'
import { apiRequest } from './request'
import { dedupedGetRequest } from './requestDedupe'

/**
 * GET /app-api/exam/paper/page
 * @param {string} query - URLSearchParams.toString()
 */
export async function fetchPaperPageByQuery(query, { skipAuth = false, force = false } = {}) {
  const load = async () => {
    console.log('========== 试卷列表 ==========')
    console.log('URL:', `${PAPER_PAGE_URL}?${query}`)
    const result = await apiRequest(`exam/paper/page?${query}`, {
      skipLoginPrompt: true,
      skipAuth,
    })
    console.log('试卷列表响应:', JSON.stringify(result, null, 2))
    return result
  }

  if (force) {
    return load()
  }

  const cacheKey = `paper-page:${skipAuth ? 'guest' : 'auth'}:${query}`
  return dedupedGetRequest(cacheKey, load)
}