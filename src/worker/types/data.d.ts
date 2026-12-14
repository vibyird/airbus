export interface UserRecord {
  uid: number
  nickname: string
  email: string
  password: string
}

export interface SessionRecord {
  token: string
  uid: number
  expires: string
}

export type User = Omit<UserRecord, 'password'>

export interface ProviderRecord {
  token: string
  name: string
  subscribe_uri: string
  hosts: string
  nameservers: string
  direct_domains: string
  exclude_regex: string
}

export interface Provider {
  name: string
  token: string
  subscribeUrl: string
  hosts?: Map<string, string>
  nameservers?: string[]
  directDomains?: string[]
  excludeRegex?: RegExp
}

export type Env = {
  Variables: {
    user: User
  }
}
