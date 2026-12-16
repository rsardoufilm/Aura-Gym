// Cloudflare Pages Function: keep Firebase's redirect helper on the app's own origin.
// Firebase requires a transparent reverse proxy here; a 302 to firebaseapp.com would reintroduce
// the third-party-storage problem on modern browsers.
const FIREBASE_AUTH_ORIGIN = 'https://aura-gym-bc8c5.firebaseapp.com'
const ALLOWED_METHODS = new Set(['GET', 'POST', 'HEAD', 'OPTIONS'])

export async function onRequest({ request }) {
  const incoming = new URL(request.url)

  // This handler is deliberately restricted to Firebase's helper path and fixed upstream.
  // It is not a general-purpose proxy and cannot be used to reach arbitrary hosts.
  if (!incoming.pathname.startsWith('/__/auth/')) {
    return new Response('Not Found', { status: 404 })
  }

  if (!ALLOWED_METHODS.has(request.method)) {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, POST, HEAD, OPTIONS', 'Cache-Control': 'no-store' },
    })
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, FIREBASE_AUTH_ORIGIN)

  try {
    // Preserve method, body, query string, and Firebase headers while changing only the host.
    const upstreamRequest = new Request(upstreamUrl, request)
    upstreamRequest.headers.set('Cache-Control', 'no-store')
    const upstreamResponse = await fetch(upstreamRequest)

    // Auth helper responses must never be cached by browser or edge caches.
    const headers = new Headers(upstreamResponse.headers)
    headers.set('Cache-Control', 'no-store, max-age=0')
    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers,
    })
  } catch (error) {
    // Do not log request URLs or bodies: they can contain short-lived OAuth state.
    console.error('[WakeUp Muscle] Firebase auth proxy failed:', error?.name || 'Error')
    return new Response(JSON.stringify({
      error: 'firebase-auth-proxy-unavailable',
      message: 'Não foi possível conectar ao serviço de autenticação. Tente novamente.',
    }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  }
}
