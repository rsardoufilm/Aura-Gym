import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const script = path.resolve('scripts/check-apk-firebase-bridge.mjs')

describe('final APK Firebase bridge validation', () => {
  it('rejects a missing APK argument', () => {
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8' })
    expect(result.status).toBe(2)
    expect(result.stderr).toContain('Usage:')
  })

  it('rejects a path that does not exist', () => {
    const missing = path.join(os.tmpdir(), 'missing-wakeup-muscle-debug.apk')
    const result = spawnSync(process.execPath, [script, missing], { encoding: 'utf8' })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('APK not found')
  })

  it('rejects malformed APK data rather than passing open', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wakeup-invalid-apk-'))
    try {
      const invalid = path.join(dir, 'broken.apk')
      fs.writeFileSync(invalid, 'not a ZIP/APK')
      const result = spawnSync(process.execPath, [script, invalid], { encoding: 'utf8' })
      expect(result.status).not.toBe(0)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
