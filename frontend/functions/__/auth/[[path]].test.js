import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequest } from './[[path]].js'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('Firebase auth reverse proxy', () => {
  it('forwards GET helper requests to the fixed Firebase auth domain and preserves query strings', async () => {
    const upstream = vi.fn(async () => new Response('ok', { status: 200 }))
    globalThis.fetch = upstream
    const request = new Request('https://auragym.aurapro.uk/__/auth/handler?state=opaque')
    const response = await onRequest({ request })

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('ok')
    expect(upstream).toHaveBeenCalledOnce()
    const proxied = upstream.mock.calls[0][0]
    expect(proxied.url).toBe('https://aura-gym-bc8c5.firebaseapp.com/__/auth/handler?state=opaque')
    expect(proxied.method).toBe('GET')
    expect(response.headers.get('cache-control')).toContain('no-store')
  })

  it('preserves POST bodies used by the Firebase redirect helper', async () => {
    const upstream = vi.fn(async request => new Response(await request.text(), { status: 200 }))
    globalThis.fetch = upstream
    const request = new Request('https://auragym.aurapro.uk/__/auth/handler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'code=opaque&state=opaque',
    })
    const response = await onRequest({ request })
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('code=opaque&state=opaque')
    expect(upstream.mock.calls[0][0].url).toBe('https://aura-gym-bc8c5.firebaseapp.com/__/auth/handler')
  })

  it('rejects unsupported methods without contacting Firebase', async () => {
    const upstream = vi.fn()
    globalThis.fetch = upstream
    const response = await onRequest({
      request: new Request('https://auragym.aurapro.uk/__/auth/handler', { method: 'PUT' }),
    })
    expect(response.status).toBe(405)
    expect(upstream).not.toHaveBeenCalled()
  })

  it('returns a controlled 502 when Firebase is unreachable', async () => {
    globalThis.fetch = vi.fn(async () => { throw new TypeError('network down') })
    const response = await onRequest({
      request: new Request('https://auragym.aurapro.uk/__/auth/handler'),
    })
    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({ error: 'firebase-auth-proxy-unavailable' })
  })
})
