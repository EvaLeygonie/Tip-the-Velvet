import type { Config, Context } from '@netlify/edge-functions'

// The site is a single-page app, so every URL is served the same index.html and the canonical
// tag only appeared once React had run. Google then saw e.g. /performers and /events as
// identical and dropped one as a duplicate. This puts the tag into the HTML itself.
// Keep SITE_URL and the patterns in step with Seo.tsx and the routes in App.tsx.
const SITE_URL = 'https://www.tipthevelvet.nu'

const INDEXABLE_PATHS = [
  /^\/$/,
  /^\/(events|casting-call|about|dresscode|join|performers)$/,
  /^\/events\/(event|old)\/[^/]+$/,
  /^\/performers\/[^/]+$/,
]

export default async (req: Request, context: Context): Promise<Response> => {
  const response = await context.next()
  if (req.method !== 'GET' || response.status !== 200) return response
  if (!response.headers.get('content-type')?.includes('text/html')) return response

  // /dresscode/ and /dresscode are the same page; point both at the version without a slash.
  const { pathname } = new URL(req.url)
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (!INDEXABLE_PATHS.some((pattern) => pattern.test(path))) return response

  const html = await response.text()
  if (!html.includes('</head>')) return new Response(html, response)

  const href = `${SITE_URL}${path === '/' ? '' : path}`
  const tag = `<link data-static rel="canonical" href="${href}" />`
  const headers = new Headers(response.headers)
  headers.delete('content-length')
  return new Response(html.replace('</head>', `${tag}</head>`), {
    status: response.status,
    headers,
  })
}

export const config: Config = {
  path: '/*',
  excludedPath: ['/assets/*', '/*.*'],
}
