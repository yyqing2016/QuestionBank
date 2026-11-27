export const PAPER_LIST_REFRESH_CATEGORY_KEY = 'paper_list_refresh_category_id'

export function markPaperListNeedsRefresh(categoryId) {
  if (categoryId == null || categoryId === '') return
  sessionStorage.setItem(PAPER_LIST_REFRESH_CATEGORY_KEY, String(categoryId))
}

export function consumePaperListRefresh(categoryId) {
  if (categoryId == null || categoryId === '') return false
  const pending = sessionStorage.getItem(PAPER_LIST_REFRESH_CATEGORY_KEY)
  if (pending && String(pending) === String(categoryId)) {
    sessionStorage.removeItem(PAPER_LIST_REFRESH_CATEGORY_KEY)
    return true
  }
  return false
}