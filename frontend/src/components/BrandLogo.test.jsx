// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BrandLogo from './BrandLogo.jsx'

const state = vi.hoisted(() => ({ theme: 'light' }))
vi.mock('../store/useStore.js', () => ({
  useStore: selector => selector({ S: { theme: state.theme } }),
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('WakeUp Muscle BrandLogo', () => {
  it('selects the matching light and dark wordmarks when the saved theme changes', () => {
    state.theme = 'dark'
    act(() => root.render(<BrandLogo variant="wordmark" size={80} />))
    expect(host.querySelector('img').getAttribute('src')).toContain('01_logo_principal_fundo_escuro.svg')
    state.theme = 'light'
    act(() => root.render(<BrandLogo variant="wordmark" size={80} />))
    expect(host.querySelector('img').getAttribute('src')).toContain('02_logo_principal_fundo_claro.svg')
  })

  it('uses the official app icon for the compact symbol position', () => {
    state.theme = 'light'
    act(() => root.render(<BrandLogo size={44} />))
    expect(host.querySelector('img').getAttribute('src')).toContain('05_icone_app.svg')
  })

  it('falls back locally when the selected SVG cannot load', () => {
    state.theme = 'dark'
    act(() => root.render(<BrandLogo variant="wordmark" />))
    act(() => host.querySelector('img').dispatchEvent(new Event('error')))
    expect(host.querySelector('img').getAttribute('src')).toContain('01_logo_principal_fundo_escuro.png')
  })
})
