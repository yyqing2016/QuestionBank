/**
 * 构建前自动递增 patch 版本，并写入 package.json、package-lock.json、src/config/appVersion.js
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkgPath = path.join(root, 'package.json')
const lockPath = path.join(root, 'package-lock.json')
const appVersionPath = path.join(root, 'src/config/appVersion.js')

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

const appVersionSource = `/** 应用版本号（npm run build 时自动递增，与 package.json 同步） */
export const APP_VERSION = 'v${next}'
`
fs.writeFileSync(appVersionPath, appVersionSource)

console.log(`[bump-version] v${prev} → v${next}`)