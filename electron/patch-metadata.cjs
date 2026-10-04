/**
 * Patch the Windows executable with correct product metadata.
 *
 * electron-builder normally does this via `signAndEditExecutable`, but that
 * step downloads winCodeSign and fails to extract it on Windows machines
 * without Developer Mode (the archive contains macOS symlinks). rcedit is
 * already in the extracted cache, so we run it directly instead.
 *
 * Usage: node electron/patch-metadata.cjs [path-to-exe]
 */
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const pkg = require('../package.json')

const DEFAULT_EXE = path.join(__dirname, '..', 'release', 'win-unpacked', `${pkg.build.productName}.exe`)

const exePath = process.argv[2] || DEFAULT_EXE

if (!fs.existsSync(exePath)) {
  console.error(`[patch-metadata] executable not found: ${exePath}`)
  process.exit(1)
}

// Any extracted winCodeSign cache directory contains rcedit-x64.exe.
const cacheRoot = path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache', 'winCodeSign')
let rcedit = null
if (fs.existsSync(cacheRoot)) {
  for (const dir of fs.readdirSync(cacheRoot)) {
    const candidate = path.join(cacheRoot, dir, 'rcedit-x64.exe')
    if (fs.existsSync(candidate)) rcedit = candidate
  }
}

if (!rcedit) {
  console.error('[patch-metadata] rcedit-x64.exe not found in electron-builder cache.')
  process.exit(1)
}

const version = (pkg.version || '1.0.0') + '.0'
const author = (pkg.author && pkg.author.name) || pkg.author || ''
const description = pkg.description || pkg.build.productName

const fields = [
  ['ProductName', pkg.build.productName],
  ['CompanyName', author],
  ['FileDescription', description],
  ['LegalCopyright', `Copyright (C) ${new Date().getFullYear()} ${author}`.trim()],
  ['OriginalFilename', path.basename(exePath)],
  ['FileVersion', version],
  ['ProductVersion', version],
]

for (const [key, value] of fields) {
  if (!value) continue
  execFileSync(rcedit, [exePath, '--set-version-string', key, value], { stdio: 'inherit' })
  execFileSync(rcedit, [exePath, '--set-file-version', version], { stdio: 'inherit' })
  execFileSync(rcedit, [exePath, '--set-product-version', version], { stdio: 'inherit' })
}

console.log(`[patch-metadata] patched ${exePath} as ${pkg.build.productName} v${pkg.version}`)
