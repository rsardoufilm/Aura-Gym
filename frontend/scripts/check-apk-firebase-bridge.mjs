#!/usr/bin/env node
/**
 * Inspects the exact APK intended for upload. Uses only Android SDK/JDK tools already present
 * on GitHub's Android build runner; no external decompiler or npm package is required.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const apk = process.argv[2]
if (!apk) {
  console.error('Usage: node scripts/check-apk-firebase-bridge.mjs <apk>')
  process.exit(2)
}
const file = path.resolve(apk)
if (!fs.existsSync(file)) {
  console.error(`APK not found: ${file}`)
  process.exit(1)
}
const errors = []
const assert = (ok, message) => { if (!ok) errors.push(message) }
const run = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 24 * 1024 * 1024 })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `${command} failed`)
  return result.stdout
}
const entries = run('unzip', ['-Z1', file]).split(/\r?\n/).filter(Boolean)
const dex = entries.filter((name) => /^classes(\d+)?\.dex$/.test(name))
assert(dex.length > 0, 'APK contains no DEX files')

if (entries.includes('assets/capacitor.plugins.json')) {
  const raw = run('unzip', ['-p', file, 'assets/capacitor.plugins.json'])
  let registry = []
  try { registry = JSON.parse(raw) } catch { errors.push('APK Capacitor plugin registry is invalid JSON') }
  const item = registry.find((entry) => entry.pkg === '@capacitor-firebase/authentication')
  assert(item?.classpath === 'io.capawesome.capacitorjs.plugins.firebase.authentication.FirebaseAuthenticationPlugin',
    'APK registry does not map Firebase Authentication to its official native class')
} else {
  errors.push('APK is missing assets/capacitor.plugins.json')
}

let dexStrings = ''
for (const name of dex) {
  // Pipe DEX bytes through strings to avoid loading large binary files into the Node process.
  const result = spawnSync('bash', ['-lc', 'unzip -p "$1" "$2" | strings', '_', file, name],
    { encoding: 'utf8', maxBuffer: 24 * 1024 * 1024 })
  if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr)
  dexStrings += result.stdout
}
assert(dexStrings.includes('io/capawesome/capacitorjs/plugins/firebase/authentication/FirebaseAuthenticationPlugin'),
  'Compiled DEX is missing FirebaseAuthenticationPlugin')
assert(dexStrings.includes('GoogleAuthProviderHandler'),
  'Compiled DEX is missing the official Google provider handler')
assert(dexStrings.includes('signInWithGoogle'),
  'Compiled DEX is missing the signInWithGoogle method symbol')

const jsFiles = entries.filter((name) => name.startsWith('assets/public/assets/') && name.endsWith('.js'))
let jsProxy = false
let jsCall = false
let jsSkipNative = false
for (const name of jsFiles) {
  const result = spawnSync('unzip', ['-p', file, name], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
  if (result.status !== 0) continue
  const source = result.stdout
  if (source.includes('FirebaseAuthentication')) jsProxy = true
  if (source.includes('signInWithGoogle')) jsCall = true
  if (source.includes('skipNativeAuth')) jsSkipNative = true
}
assert(jsProxy, 'APK JavaScript bundle lacks the FirebaseAuthentication proxy')
assert(jsCall, 'APK JavaScript bundle lacks signInWithGoogle')
assert(jsSkipNative, 'APK JavaScript bundle lacks skipNativeAuth=true configuration')

const bad = errors.length > 0
if (bad) {
  console.error('Final APK Firebase Authentication gate FAILED:')
  for (const error of errors) console.error(' - ' + error)
  process.exit(1)
}
console.log('Final APK Firebase Authentication gate PASSED:')
console.log(` - DEX files inspected: ${dex.length}`)
console.log(' - official plugin registry/class and Google handler present')
console.log(' - signInWithGoogle native method symbol present')
console.log(' - JS proxy + native method invocation + skipNativeAuth present')
