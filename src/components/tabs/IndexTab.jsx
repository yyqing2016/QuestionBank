import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUserInfo, hasUserSession } from '../../utils/auth'
import {
  fetchQuestionCategoryTree,
  findCategoryPathInTree,
  getCategoryChildren,
  getCategoryRecordId,
  isCategoryLeaf,
  isChargeTypeFree,
  isChargeTypePaid,
  normalizeCategoryTreeResponse,
} from '../../utils/examCategory'
import AlertDialog from '../AlertDialog'
import '../../styles/IndexTab.css'

const CATEGORY_STORAGE_KEY = 'index_selected_category_id'

function isAuthRelatedError(message) {
  return /未登录|登录|401|token|Token/i.test(message || '')
}

function IndexTab() {
  const navigate = useNavigate()
  const userInfo = getUserInfo()

  const [errorAlert, setErrorAlert] = useState(null)
  const [categoryTree, setCategoryTree] = useState([])
  const [categoryNavStack, setCategoryNavStack] = useState([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)

  const showErrorAlert = (message, retry) => {
    if (!message) return
    setErrorAlert({ message, retry })
  }

  const clearErrorAlert = () => setErrorAlert(null)

  const openPaperListForCategory = (cat) => {
    const cid = getCategoryRecordId(cat)
    if (cid == null) return
    const normalized = { ...cat, id: cid }
    sessionStorage.setItem(CATEGORY_STORAGE_KEY, String(cid))
    const categoryName = encodeURIComponent(normalized.name || normalized.categoryName || '')
    navigate(`/main/paper-list?categoryId=${cid}&categoryName=${categoryName}`, {
      state: { category: normalized },
    })
  }

  const restoreCategoryNavFromTree = (tree) => {
    const savedId = sessionStorage.getItem(CATEGORY_STORAGE_KEY)
    if (!savedId) {
      if (tree[0] && !isCategoryLeaf(tree[0])) {
        setCategoryNavStack([tree[0]])
      }
      return
    }

    const path = findCategoryPathInTree(tree, savedId)
    if (!path?.length) return
    if (path.length > 1) {
      setCategoryNavStack(path.slice(0, -1))
    }
  }

  const loadCategories = async () => {
    setCategoriesLoading(true)
    clearErrorAlert()
    try {
      const result = await fetchQuestionCategoryTree({
        skipAuth: !hasUserSession(),
      })
      const tree = normalizeCategoryTreeResponse(result.data)
      setCategoryTree(tree)
      setCategoryNavStack([])
      if (tree.length > 0) {
        restoreCategoryNavFromTree(tree)
      }
    } catch (err) {
      if (!isAuthRelatedError(err.message)) {
        showErrorAlert(err.message || '获取科目树失败', () => loadCategories())
      }
    } finally {
      setCategoriesLoading(false)
    }
  }

  const currentLevelCategories = categoryNavStack.length === 0
    ? categoryTree
    : getCategoryChildren(categoryNavStack[categoryNavStack.length - 1])

  const handleCategoryBreadcrumbRoot = () => {
    setCategoryNavStack([])
  }

  const handleCategoryBreadcrumbJump = (index) => {
    setCategoryNavStack((prev) => prev.slice(0, index + 1))
  }

  const handleCategoryChange = (cat) => {
    if (!isCategoryLeaf(cat)) {
      setCategoryNavStack((prev) => [...prev, cat])
      return
    }
    openPaperListForCategory(cat)
  }

  useEffect(() => {
    let active = true
    const run = async () => {
      setCategoriesLoading(true)
      clearErrorAlert()
      try {
        const result = await fetchQuestionCategoryTree({
          skipAuth: !hasUserSession(),
        })
        if (!active) return
        const tree = normalizeCategoryTreeResponse(result.data)
        setCategoryTree(tree)
        setCategoryNavStack([])
        if (tree.length > 0) {
          restoreCategoryNavFromTree(tree)
        }
      } catch (err) {
        if (!active) return
        if (!isAuthRelatedError(err.message)) {
          showErrorAlert(err.message || '获取科目树失败', () => loadCategories())
        }
      } finally {
        if (active) setCategoriesLoading(false)
      }
    }
    run()
    return () => {
      active = false
    }
  }, [])

  const isRootCategoryLevel = categoryNavStack.length === 0
  const currentParentCategory = categoryNavStack[categoryNavStack.length - 1]

  const handleCategoryBack = () => {
    if (categoryNavStack.length <= 1) {
      handleCategoryBreadcrumbRoot()
    } else {
      handleCategoryBreadcrumbJump(categoryNavStack.length - 2)
    }
  }

  const renderCategoryCard = (cat) => {
    const chipId = getCategoryRecordId(cat)
    const isParent = !isCategoryLeaf(cat)
    const active = isParent
      ? categoryNavStack.some((n) => String(getCategoryRecordId(n)) === String(chipId))
      : false
    const title = cat.name || cat.categoryName || `科目 ${chipId ?? ''}`
    const paid = isChargeTypePaid(cat.chargeType)

    return (
      <button
        key={chipId ?? title}
        type="button"
        role="tab"
        aria-selected={active}
        className={`category-card${active ? ' active' : ''}${isParent ? ' has-children' : ' leaf'}${isRootCategoryLevel ? ' root' : ' child'}`}
        onClick={() => handleCategoryChange(cat)}
      >
        {cat.coverUrl ? (
          <div className="category-card-cover">
            <img src={cat.coverUrl} alt="" loading="lazy" />
          </div>
        ) : (
          <div className="category-card-cover placeholder" aria-hidden="true">
            <span>{String(title).charAt(0) || '科'}</span>
          </div>
        )}
        <div className="category-card-body">
          <p className="category-card-title">{title}</p>
          <div className="category-card-meta">
            {isChargeTypeFree(cat.chargeType) ? (
              <span className="category-card-tag free">免费</span>
            ) : paid ? (
              <span className="category-card-tag paid">付费</span>
            ) : null}
            {cat.purchased === true && paid && (
              <span className="category-card-tag ok">已开通</span>
            )}
            {isParent ? (
              <span className="category-card-more">进入</span>
            ) : (
              <span className="category-card-more">试卷</span>
            )}
          </div>
        </div>
      </button>
    )
  }

  return (
    <div className="index-tab">
      <div className="index-banner">
        <h1>题库学习</h1>
        <p>{userInfo?.nickname ? `欢迎回来，${userInfo.nickname}` : '欢迎使用在线题库'}</p>
      </div>

      {(categoriesLoading || categoryTree.length > 0) && (
        <div className="category-section">
          <div className="category-section-label">科目</div>
          {categoriesLoading ? (
            <div className="category-loading">加载科目...</div>
          ) : (
            <>
              {!isRootCategoryLevel && (
                <div className="category-subpanel">
                  <div className="category-subpanel-head">
                    <button type="button" className="category-back-btn" onClick={handleCategoryBack}>
                      ← 返回
                    </button>
                    <span className="category-subpanel-title">
                      {currentParentCategory?.name || currentParentCategory?.categoryName || '下级科目'}
                    </span>
                  </div>
                  <div className="category-breadcrumb" aria-label="科目层级">
                    <button type="button" className="category-crumb" onClick={handleCategoryBreadcrumbRoot}>
                      全部科目
                    </button>
                    {categoryNavStack.map((item, index) => (
                      <span key={getCategoryRecordId(item)} className="category-crumb-wrap">
                        <span className="category-crumb-sep">›</span>
                        <button
                          type="button"
                          className="category-crumb"
                          onClick={() => handleCategoryBreadcrumbJump(index)}
                        >
                          {item.name || item.categoryName}
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div
                className={`category-grid${isRootCategoryLevel ? ' category-grid--root' : ' category-grid--child'}`}
                role="tablist"
                aria-label="选择题库科目"
              >
                {currentLevelCategories.map((cat) => renderCategoryCard(cat))}
              </div>

              {categoryTree.length > 0 && currentLevelCategories.length === 0 && (
                <p className="category-level-hint">该分类下暂无子科目</p>
              )}
              {categoryTree.length > 0
                && currentLevelCategories.every((c) => !isCategoryLeaf(c))
                && currentLevelCategories.length > 0
                && !isRootCategoryLevel && (
                <p className="category-level-hint">请选择最后一级科目</p>
              )}
            </>
          )}
        </div>
      )}

      {!categoriesLoading && categoryTree.length === 0 && (
        <div className="tab-empty">暂无科目</div>
      )}

      <AlertDialog
        open={!!errorAlert}
        title="提示"
        message={errorAlert?.message}
        confirmText="知道了"
        retryText={errorAlert?.retry ? '重试' : undefined}
        onRetry={errorAlert?.retry}
        onClose={clearErrorAlert}
      />
    </div>
  )
}

export default IndexTab