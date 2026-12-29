import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function securityHeaders(env) {
  const sources = ["'self'"]
  if (env.VITE_SUPABASE_URL) {
    const url = new URL(env.VITE_SUPABASE_URL)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) {
      throw new Error('Supabase requires HTTPS outside local development.')
    }
    sources.push(url.origin, url.origin.replace(/^http/, 'ws'))
  }
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY && !env.VITE_SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_')) {
    throw new Error('Use a Supabase publishable key in the browser.')
  }
  const policy = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
    'connect-src ' + sources.join(' '),
  ].join('; ')
  return {
    name: 'demo-security-headers',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy } }]
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: [
        '/*',
        "  Content-Security-Policy: " + policy + "; frame-ancestors 'none'",
        '  X-Frame-Options: DENY',
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: no-referrer',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
        '  X-Robots-Tag: noindex, nofollow',
        '',
      ].join('\n') })
    },
  }
}

export default defineConfig(({ mode }) => ({
  build: { assetsInlineLimit: 0 },
  plugins: [react(), tailwindcss(), securityHeaders(loadEnv(mode, process.cwd(), 'VITE_'))],
}))
