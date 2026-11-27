const DEFAULT_TTL_MS = 5000

/**
 * 短时合并相同 key 的 GET 类请求（Strict Mode 双挂载等）
 */
export function createDedupedFetcher(ttlMs = DEFAULT_TTL_MS) {
  const store = new Map()

  async function fetchDeduped(key, fn) {
    const now = Date.now()
    let bucket = store.get(key)
    if (!bucket) {
      bucket = { data: null, expiresAt: 0, inflight: null }
      store.set(key, bucket)
    }
    if (bucket.data && bucket.expiresAt > now) {
      return bucket.data
    }
    if (bucket.inflight) {
      return bucket.inflight
    }

    bucket.inflight = (async () => {
      try {
        const data = await fn()
        bucket.data = data
        bucket.expiresAt = Date.now() + ttlMs
        return data
      } finally {
        bucket.inflight = null
      }
    })()

    return bucket.inflight
  }

  fetchDeduped.clear = () => store.clear()

  return fetchDeduped
}

export const dedupedGetRequest = createDedupedFetcher()

export function clearDedupedGetCache() {
  dedupedGetRequest.clear()
}