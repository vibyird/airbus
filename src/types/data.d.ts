export interface User {
  uid: number
  nickname: string
  email: string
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
