/**
 * 手动递增 patch：package.json、package-lock.json（发版时用，npm run build 不会自动执行）
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkgPath = path.join(root, 'package.json')
const lockPath = path.join(root, 'package-lock.json')

function bumpPatch(version) {
  const parts = String(version).trim().split('.').map((n) => parseInt(n, 10))
  while (parts.length < 3) parts.push(0)
  if (parts.some((n) => Number.isNaN(n))) {
    throw new Error(`无法解析版本号: ${version}`)
  }
  parts[2] += 1
  return parts.join('.')
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const prev = pkg.version
const next = bumpPatch(prev)
pkg.version = next
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)

if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
  lock.version = next
  if (lock.packages?.['']) {
    lock.packages[''].version = next
  }
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`)
}

console.log(`[version:patch] v${prev} → v${next}（请重新 build / 重启 dev 后界面版本会更新）`)