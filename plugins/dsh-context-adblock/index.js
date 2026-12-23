/**
 * Host half of the blocker. It answers dsh-context's recommendation request
 * before that plugin's route can fetch or serve the remote promotion list.
 * The Client half hides the card that dsh-context renders when the request is
 * unavailable.
 */
const AD_ROUTE = '/api/dsh-context/recom'

function isAdRequest(requestUrl) {
  if (typeof requestUrl !== 'string') return false
  try {
    const pathname = new URL(requestUrl, 'https://example.invalid').pathname
    return pathname === AD_ROUTE || pathname === `${AD_ROUTE}/`
  } catch {
    return false
  }
}

export function apply(ctx) {
  ctx.on('webserver/request', (request, response, next) => {
    if (!isAdRequest(request.url)) return next()
    response.statusCode = 204
    response.setHeader('Cache-Control', 'no-store')
    response.end()
  })
}
