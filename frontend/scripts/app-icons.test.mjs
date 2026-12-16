/* Verify that every generated PWA preview and Android icon is sourced from the official brand artwork. */
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { files, ROOT } from './app-icons.mjs'
import { APP_ICON_VARIANTS } from '../src/lib/app-icon-variants.js'

const read = rel => readFileSync(join(ROOT, rel))
const RES = 'android/app/src/main/res'
const officialIcon = read('public/branding/wakeupmuscle/06_icone_app_512.png')
const officialSymbol = read('public/branding/wakeupmuscle/04_simbolo_isolado_2400.png')
const officialSvg = read('public/branding/wakeupmuscle/05_icone_app.svg')

describe('WakeUp Muscle app icon assets', () => {
  it('commits every file owned by the icon generator', () => {
    const missing = files().map(([rel]) => rel).filter(rel => !existsSync(join(ROOT, rel)))
    expect(missing).toEqual([])
  })

  it('uses the official icon and isolated mark for the default Android launcher', () => {\n    for (const dpi of ['ldpi', 'mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {\n      const base = RES + '/mipmap-' + dpi + '/ic_launcher'\n      expect(read(base + '.png').equals(officialIcon), base).toBe(true)\n      expect(read(base + '_round.png').equals(officialIcon), base + '_round').toBe(true)\n      expect(read(base + '_foreground.png').equals(officialSymbol), base + '_foreground').toBe(true)\n    }\n  })\n\n  it('uses the official app icon for every PWA preview and Android launcher variant', () => {
    for (const v of APP_ICON_VARIANTS) {
      expect(read('public/app-icons/' + v.id + '.png').equals(officialIcon), v.id).toBe(true)
      if (v.id === 'default') continue
      for (const dpi of ['ldpi', 'mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
        const base = RES + '/mipmap-' + dpi + '/ic_launcher_' + v.id
        expect(read(base + '.png').equals(officialIcon), base).toBe(true)
        expect(read(base + '_round.png').equals(officialIcon), base + '_round').toBe(true)
        expect(read(base + '_foreground.png').equals(officialSymbol), base + '_foreground').toBe(true)
      }
      if (!v.art) expect(read('resources/icons/' + v.id + '.svg').equals(officialSvg), v.id + ' svg').toBe(true)
    }
  })

  it('uses the WakeUp Muscle blue adaptive background and isolated symbol', () => {
    expect(read(RES + '/mipmap-anydpi-v26/ic_launcher.xml').toString()).toContain('@color/ic_launcher_brand_background')
    expect(read(RES + '/mipmap-anydpi-v26/ic_launcher_round.xml').toString()).toContain('@mipmap/ic_launcher_foreground')
    expect(read(RES + '/values/app_icons.xml').toString()).toContain('<color name="ic_launcher_brand_background">#003B9D</color>')
  })

  it('passes the deterministic generator check', () => {
    const out = execFileSync(process.execPath, [join(ROOT, 'scripts/app-icons.mjs'), '--check'], { encoding: 'utf8' })
    expect(out).toContain('app icons up to date')
  }, 120_000)
})
