import shadowrocketConfig from '@server/assets/shadowrocket.conf'
import Auth from '@server/router/middlewares/auth'
import { getClashProxyConfig, getProviderList, getShadowrocketProxyConfig } from '@server/services/provider'
import type { Env } from '@server/types/data'
import { HTTPError, isContentfulStatusCode } from '@server/utils/utils'
import { Hono as Router } from 'hono'
import { HTTPException } from 'hono/http-exception'

const router = new Router<Env>()

const auth = Auth()

router.get('/list', auth, async (ctx) => {
  const user = ctx.get('user')
  const providers = await getProviderList(user.uid)
  return ctx.json({
    providers: providers,
  })
})

router.get('/proxy/:token', async (ctx) => {
  try {
    const token = ctx.req.param('token')
    const userAgent = ctx.req.header('User-Agent')
    if (!token || !userAgent) {
      return ctx.notFound()
    }

    let res: { headers: Headers; body: string } | null = null
    if (/Clash|Stash/i.test(userAgent)) {
      res = await getClashProxyConfig(token, userAgent)
    } else if (/Shadowrocket/i.test(userAgent)) {
      res = await getShadowrocketProxyConfig(token, userAgent)
    } else {
      return ctx.notFound()
    }

    if (!res) {
      return ctx.notFound()
    }

    const { headers, body } = res
    return new Response(body, {
      headers,
    })
  } catch (err) {
    if (err instanceof HTTPError) {
      throw new HTTPException(isContentfulStatusCode(err.status) ? err.status : 500)
    } else {
      throw err
    }
  }
})

router.get('/config/:filename', async (ctx) => {
  const filename = ctx.req.param('filename')

  if ('shadowrocket.conf' === filename) {
    ctx.header('Content-Disposition', 'attachment; filename=shadowrocket.conf')
    return ctx.text(shadowrocketConfig)
  }
  return ctx.notFound()
})

router.get('/rule/:path{.+}', async (ctx) => {
  const path = ctx.req.param('path')

  return await fetch(`https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/refs/heads/master/rule/${path}`)
})

export default router
