import { describe, it, expect } from 'vitest'
import { readAuthConfig, publicAuthConfig } from './authConfig'

describe('readAuthConfig', () => {
  it('uses defaults when env is empty', () => {
    expect(readAuthConfig({})).toEqual({
      url: 'http://localhost:8080',
      realm: 'ludinator',
      clientId: 'ludinator-web',
      issuer: 'http://localhost:8080/realms/ludinator',
      jwksUrl: 'http://localhost:8080/realms/ludinator/protocol/openid-connect/certs',
      admin: null,
    })
  })

  it('does not double the trailing slash', () => {
    const c = readAuthConfig({ KEYCLOAK_URL: 'https://id.example.org/' })
    expect(c.url).toBe('https://id.example.org')
    expect(c.issuer).toBe('https://id.example.org/realms/ludinator')
  })

  it('treats empty strings as unset', () => {
    const c = readAuthConfig({ KEYCLOAK_URL: '', KEYCLOAK_REALM: '', KEYCLOAK_CLIENT_ID: '' })
    expect(c.url).toBe('http://localhost:8080')
    expect(c.realm).toBe('ludinator')
    expect(c.clientId).toBe('ludinator-web')
  })

  it('reads overrides', () => {
    const c = readAuthConfig({ KEYCLOAK_REALM: 'r', KEYCLOAK_CLIENT_ID: 'c' })
    expect(c.issuer).toBe('http://localhost:8080/realms/r')
    expect(c.clientId).toBe('c')
  })

  it('has no admin client without a secret (absent or empty)', () => {
    expect(readAuthConfig({}).admin).toBeNull()
    expect(readAuthConfig({ KEYCLOAK_ADMIN_CLIENT_SECRET: '' }).admin).toBeNull()
  })

  it('reads the admin client from the environment', () => {
    expect(readAuthConfig({ KEYCLOAK_ADMIN_CLIENT_SECRET: 's' }).admin).toEqual({
      clientId: 'ludinator-admin',
      clientSecret: 's',
    })
    expect(
      readAuthConfig({ KEYCLOAK_ADMIN_CLIENT_ID: 'x', KEYCLOAK_ADMIN_CLIENT_SECRET: 's' }).admin,
    ).toEqual({ clientId: 'x', clientSecret: 's' })
  })

  it('never exposes the admin client publicly', () => {
    const pub = publicAuthConfig(readAuthConfig({ KEYCLOAK_ADMIN_CLIENT_SECRET: 's3cr3t' }))
    expect(pub).not.toHaveProperty('admin')
    expect(JSON.stringify(pub)).not.toContain('s3cr3t')
  })

  it('exposes only url, realm and clientId publicly', () => {
    expect(publicAuthConfig(readAuthConfig({}))).toEqual({
      url: 'http://localhost:8080',
      realm: 'ludinator',
      clientId: 'ludinator-web',
    })
  })
})
