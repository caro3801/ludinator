export interface AuthConfig {
  url: string
  realm: string
  clientId: string
  issuer: string
  jwksUrl: string
}

export interface PublicAuthConfig {
  url: string
  realm: string
  clientId: string
}

const DEFAULT_URL = 'http://localhost:8080'
const DEFAULT_REALM = 'ludinator'
const DEFAULT_CLIENT_ID = 'ludinator-web'

export function readAuthConfig(env: Record<string, string | undefined>): AuthConfig {
  const url = (env.KEYCLOAK_URL || DEFAULT_URL).replace(/\/+$/, '')
  const realm = env.KEYCLOAK_REALM || DEFAULT_REALM
  const clientId = env.KEYCLOAK_CLIENT_ID || DEFAULT_CLIENT_ID
  const issuer = `${url}/realms/${realm}`
  return { url, realm, clientId, issuer, jwksUrl: `${issuer}/protocol/openid-connect/certs` }
}

export function publicAuthConfig(c: AuthConfig): PublicAuthConfig {
  return { url: c.url, realm: c.realm, clientId: c.clientId }
}
