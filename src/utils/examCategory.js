import { apiRequest } from './request'

/** 后端可能返回 id 或 categoryId */
export function getCategoryRecordId(category) {
  if (!category) return null
  const raw = category.id ?? category.categoryId
  if (raw === '' || raw === undefined || raw === null) return null
  const n = Number(raw)
  return Number.isNaN(n) ? raw : n
}

export function getCategoryChildren(category) {
  if (!category) return []
  const raw = category.children ?? category.childList ?? category.nodes ?? []
  return Array.isArray(raw) ? raw : []
}

export function isCategoryLeaf(category) {
  if (!category) return false
  if (category.isLeaf === true) return true
  if (category.isLeaf === false) return false
  return getCategoryChildren(category).length === 0
}

function normalizeTreeNode(node) {
  if (!node || typeof node !== 'object') return null
  const id = getCategoryRecordId(node)
  const children = getCategoryChildren(node)
    .map(normalizeTreeNode)
    .filter(Boolean)
  return { ...node, id: id ?? node.id, children }
}

/** 解析 getCategoryTree 响应为树根数组 */
export function normalizeCategoryTreeResponse(data) {
  if (!data) return []
  let raw = []
  if (Array.isArray(data)) raw = data
  else if (Array.isArray(data.list)) raw = data.list
  else if (Array.isArray(data.tree)) raw = data.tree
  return raw.map(normalizeTreeNode).filter(Boolean)
}

/** 首页 Strict Mode 等场景下避免重复请求科目树 */
const CATEGORY_TREE_CACHE_TTL_MS = 5000
const categoryTreeCacheBySkipAuth = new Map()

function getCategoryTreeCacheBucket(skipAuth) {
  const key = skipAuth ? 'skip' : 'auth'
  if (!categoryTreeCacheBySkipAuth.has(key)) {
    categoryTreeCacheBySkipAuth.set(key, { data: null, expiresAt: 0, inflight: null })
  }
  return categoryTreeCacheBySkipAuth.get(key)
}

export function clearQuestionCategoryTreeCache() {
  categoryTreeCacheBySkipAuth.clear()
}

/**
 * 科目树 GET /app-api/exam/question-category/tree
 * 文档：AppExamQuestionCategory_getCategoryTree
 */
export async function fetchQuestionCategoryTree({ skipAuth = false } = {}) {
  const bucket = getCategoryTreeCacheBucket(skipAuth)
  const now = Date.now()
  if (bucket.data && bucket.expiresAt > now) {
    return bucket.data
  }
  if (bucket.inflight) {
    return bucket.inflight
  }

  bucket.inflight = (async () => {
    console.log('========== 科目树 ==========')
    try {
      const result = await apiRequest('exam/question-category/tree', {
        skipLoginPrompt: true,
        skipAuth,
      })
      console.log('科目树响应:', JSON.stringify(result, null, 2))
      bucket.data = result
      bucket.expiresAt = Date.now() + CATEGORY_TREE_CACHE_TTL_MS
      return result
    } finally {
      bucket.inflight = null
    }
  })()

  return bucket.inflight
}

/** @deprecated 请使用 fetchQuestionCategoryTree */
export async function fetchQuestionCategoryList(options = {}) {
  return fetchQuestionCategoryTree(options)
}

/**
 * 科目详情 GET /app-api/exam/question-category/get?id=
 */
export async function fetchQuestionCategoryDetail(categoryId, { skipAuth = false } = {}) {
  const query = `id=${encodeURIComponent(categoryId)}`
  console.log('========== 科目详情 ==========')
  const result = await apiRequest(`exam/question-category/get?${query}`, {
    skipLoginPrompt: true,
    skipAuth,
  })
  console.log('科目详情响应:', JSON.stringify(result, null, 2))
  return result
}

export function findCategoryInTree(nodes, categoryId) {
  if (!categoryId || !nodes?.length) return null
  for (const node of nodes) {
    if (String(getCategoryRecordId(node)) === String(categoryId)) return node
    const found = findCategoryInTree(getCategoryChildren(node), categoryId)
    if (found) return found
  }
  return null
}

/** 从根到目标节点的路径（含目标） */
export function findCategoryPathInTree(nodes, categoryId, trail = []) {
  if (!nodes?.length) return null
  for (const node of nodes) {
    const path = [...trail, node]
    if (String(getCategoryRecordId(node)) === String(categoryId)) return path
    const found = findCategoryPathInTree(getCategoryChildren(node), categoryId, path)
    if (found) return found
  }
  return null
}

export function findFirstLeafCategory(nodes) {
  if (!nodes?.length) return null
  for (const node of nodes) {
    if (isCategoryLeaf(node)) return node
    const leaf = findFirstLeafCategory(getCategoryChildren(node))
    if (leaf) return leaf
  }
  return null
}

/** 按开通月数取套餐价（树节点 prices 数组） */
export function getCategoryPriceByDuration(category, durationMonths) {
  const prices = category?.prices
  if (Array.isArray(prices) && prices.length) {
    const hit = prices.find((p) => Number(p.durationMonths) === Number(durationMonths))
    if (hit?.price != null) return hit.price
  }
  return category?.price ?? 0
}

/** chargeType：0 免费，1 付费 */
export function isChargeTypeFree(chargeType) {
  return chargeType === 0 || chargeType === '0'
}

export function isChargeTypePaid(chargeType) {
  return chargeType === 1 || chargeType === '1'
}

export function isCategoryFree(category) {
  if (!category) return false
  return isChargeTypeFree(category.chargeType)
}

/** 付费科目：purchased === true 才可使用（另兼容权益截止时间字段） */
export function isCategoryEntitled(category) {
  if (!category) return false
  if (isCategoryFree(category)) return true
  if (category.purchased === true) return true
  if (category.entitlementActive === true || category.hasAccess === true) {
    return true
  }
  const end =
    category.expireTime
    ?? category.endTime
    ?? category.validEndTime
    ?? category.entitlementEndTime
  if (end) {
    const t = new Date(end).getTime()
    if (!Number.isNaN(t) && t > Date.now()) return true
  }
  return false
}