import clashConfig from '@server/assets/clash.yaml'
import { HTTPError, parseMap } from '@server/utils/utils'
import { env } from 'cloudflare:workers'
import yaml from 'js-yaml'

interface ClashConfig {
  proxies: {
    name: string
    server: string
  }[]
}

interface ProviderRecord {
  token: string
  name: string
  subscribe_uri: string
  hosts: string
  nameservers: string
  direct_domains: string
  exclude_regex: string
}

interface Provider {
  name: string
  token: string
  subscribeUrl: string
  hosts?: Map<string, string>
  nameservers?: string[]
  directDomains?: string[]
  excludeRegex?: RegExp
}

function parseProvider(record: ProviderRecord): Provider {
  return {
    name: record.name,
    token: record.token,
    subscribeUrl: record.subscribe_uri,
    hosts: record.hosts ? parseMap(record.hosts) : undefined,
    nameservers: record.nameservers
      ? record.nameservers
          .split(',')
          .map((nameserver) => nameserver.trim())
          .filter(Boolean)
      : undefined,
    directDomains: record.direct_domains
      ? record.direct_domains
          .split(',')
          .map((domain) => domain.trim())
          .filter(Boolean)
      : undefined,
    excludeRegex: record.exclude_regex ? new RegExp(record.exclude_regex) : undefined,
  }
}

export async function getProviderList(uid: number): Promise<Provider[]> {
  const session = env.DB.withSession()
  const { results: providers } = await session
    .prepare('SELECT * FROM [providers] WHERE uid = ? and name != ""')
    .bind(uid)
    .all<ProviderRecord>()
  if (!providers.length) {
    return []
  }
  return providers.map((provider) => parseProvider(provider))
}

export async function getClashConfig(
  token: string,
  baseUrl: string,
): Promise<{ headers: Headers; body: string } | null> {
  const provider = await findProvider(token)
  if (!provider) {
    return null
  }

  const { filename, name: subscribeName, token: subscribeToken, subscribeUrl } = provider

  if (!filename || !subscribeName || !subscribeToken || !subscribeUrl) {
    return null
  }

  const hosts: [string, string][] = []
  if (provider.hosts && provider.hosts.size) {
    for (const [key, value] of provider.hosts) {
      hosts.push([key, value])
    }
  } else {
    hosts.push(['localhost', '127.0.0.1'])
  }

  const nameservers: string[] = []
  if (provider.nameservers && provider.nameservers.length) {
    for (const nameserver of provider.nameservers) {
      nameservers.push(nameserver)
    }
  } else {
    nameservers.push('https://doh.pub/dns-query', 'https://dns.alidns.com/dns-query')
  }

  const directDomains: string[] = []
  if (process.env.DIRECT_DOMAINS) {
    for (const domain of process.env.DIRECT_DOMAINS.split(',')
      .map((domain) => domain.trim())
      .filter(Boolean)) {
      directDomains.push(domain)
    }
  }
  if (provider.directDomains) {
    for (const domain of provider.directDomains) {
      directDomains.push(domain)
    }
  }

  const headers = new Headers()
  headers.set('Content-Disposition', `attachment; filename=${filename}.yaml`)
  headers.set('Content-Type', 'application/x-yaml; charset=UTF-8')

  const body = clashConfig
    .replace(
      /([^\r\n]*)\$\{hosts-src\}:(\s+)\$\{hosts-dest\}([^\r\n]*)(\r?\n)/m,
      hosts.map(([key, value]) => `$1${key}:$2${value}$3$4`).join(''),
    )
    .replace(/([^\r\n]*)\$\{nameserver\}([^\r\n]*)(\r?\n)/m, nameservers.map((value) => `$1${value}$2$3`).join(''))
    .replace(/\$\{subscribeName\}/g, subscribeName)
    .replace(
      /\$\{subscribeUrl\}/g,
      /^proxy\+/.test(subscribeUrl) ? `${baseUrl}/api/provider/proxy/${subscribeToken}` : subscribeUrl,
    )
    .replace(/\$\{assetsBaseUrl\}/g, process.env.ASSETS_BASE_URL ?? baseUrl)
    .replace(/([^\r\n]*)\$\{directDomain\}([^\r\n]*)(\r?\n)/m, directDomains.map((value) => `$1${value}$2$3`).join(''))

  return {
    headers,
    body,
  }
}

export async function getClashProxyConfig(
  token: string,
  userAgent: string,
): Promise<{ headers: Headers; body: string } | null> {
  const provider = await findProvider(token)
  if (!provider) {
    return null
  }

  const { subscribeUrl, excludeRegex } = provider

  if (!subscribeUrl) {
    return null
  }

  const res = await fetch(/^proxy\+/.test(subscribeUrl) ? subscribeUrl.replace(/^proxy\+/, '') : subscribeUrl, {
    headers: {
      'User-Agent': userAgent,
    },
  })

  if (!res.ok) {
    throw new HTTPError(res.status, res.statusText)
  }

  const text = await res.text()
  const config = yaml.load(text) as ClashConfig
  const proxies = config.proxies
    .filter((proxy) => (excludeRegex ? !excludeRegex.test(proxy.name) : true))
    .map((proxy) => {
      proxy.name = proxy.name.replace('🇹🇼', '🇨🇳')
      if (provider.hosts) {
        for (const [src, dest] of provider.hosts) {
          proxy.server = proxy.server.replace(src, dest)
        }
      }
      return proxy
    })

  const headers = new Headers()
  for (const [k, v] of res.headers.entries()) {
    if (['profile-update-interval', 'profile-web-page-url', 'subscription-userinfo'].includes(k)) {
      headers.set(k, v)
    }
  }
  headers.set('Content-Type', 'application/x-yaml; charset=UTF-8')

  const body = yaml.dump({
    proxies,
  })

  return {
    headers,
    body,
  }
}

export async function getShadowrocketProxyConfig(
  token: string,
  userAgent: string,
): Promise<{ headers: Headers; body: string } | null> {
  const provider = await findProvider(token)
  if (!provider) {
    return null
  }

  const { subscribeUrl, excludeRegex } = provider

  if (!subscribeUrl) {
    return null
  }

  const res = await fetch(/^proxy\+/.test(subscribeUrl) ? subscribeUrl.replace(/^proxy\+/, '') : subscribeUrl, {
    headers: {
      'User-Agent': userAgent,
    },
  })

  if (!res.ok) {
    throw new HTTPError(res.status, res.statusText)
  }

  const text = await res.text()
  const lines = Buffer.from(text, 'base64')
    .toString('utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const config = []
  const status = lines.filter((line) => /^STATUS=/i.test(line)).shift()
  if (status) {
    config.push(status)
  }

  const proxies = lines
    .filter((line) => !/^STATUS=/i.test(line))
    .filter((proxy) => {
      if (!excludeRegex) {
        return true
      }
      const [, name] = proxy.split('#')
      if (!name) {
        return true
      }
      const realName = decodeURIComponent(name)
      return !excludeRegex.test(realName)
    })
    .map((proxy) => {
      const [url, name] = proxy.split('#')
      const realName = decodeURIComponent(name)
      return `${url}#${encodeURIComponent(realName.replace('🇹🇼', '🇨🇳'))}`
    })

  if (proxies.length > 0) {
    config.push(...proxies)
  }

  const headers = new Headers()
  headers.set('Content-Type', 'text/plain; charset=UTF-8')

  const body = Buffer.from(config.join('\n'), 'utf8').toString('base64')

  return {
    headers,
    body,
  }
}

export async function findProvider(token: string): Promise<(Provider & { filename: string }) | null> {
  const session = env.DB.withSession()
  let provider = await session.prepare('SELECT * FROM [providers] WHERE token = ?').bind(token).first<ProviderRecord>()
  if (!provider) {
    return null
  }
  const filename = provider.name
  while (/^urn:airbus:/.test(provider.subscribe_uri)) {
    token = provider.subscribe_uri.replace(/^urn:airbus:/, '')
    provider = await session.prepare('SELECT * FROM [providers] WHERE token = ?').bind(token).first<ProviderRecord>()
    if (!provider) {
      return null
    }
  }
  return {
    filename,
    ...parseProvider(provider),
  }
}
