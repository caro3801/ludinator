import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

interface RealmUser {
  username: string
  firstName: string
  lastName: string
  email: string
  emailVerified: boolean
  enabled: boolean
  realmRoles?: string[]
  serviceAccountClientId?: string
  clientRoles?: Record<string, string[]>
  credentials: { type: string; value: string; temporary: boolean }[]
}

interface RealmClient {
  clientId: string
  publicClient: boolean
  standardFlowEnabled: boolean
  directAccessGrantsEnabled: boolean
  redirectUris: string[]
  webOrigins: string[]
  attributes: Record<string, string>
  serviceAccountsEnabled?: boolean
  secret?: string
}

interface RealmIdentityProvider {
  alias: string
  displayName?: string
  providerId: string
  enabled: boolean
  trustEmail: boolean
  firstBrokerLoginFlowAlias?: string
  config: Record<string, string>
}

interface Realm {
  realm: string
  enabled: boolean
  accessTokenLifespan: number
  ssoSessionIdleTimeout: number
  ssoSessionMaxLifespan: number
  roles: { realm: { name: string }[] }
  registrationAllowed: boolean
  internationalizationEnabled: boolean
  defaultLocale: string
  supportedLocales: string[]
  registrationEmailAsUsername: boolean
  loginWithEmailAllowed: boolean
  duplicateEmailsAllowed: boolean
  clients: RealmClient[]
  users: RealmUser[]
  identityProviders?: RealmIdentityProvider[]
  webAuthnPolicyPasswordlessRpEntityName?: string
  webAuthnPolicyPasswordlessUserVerificationRequirement?: string
  webAuthnPolicyPasswordlessPasskeysEnabled?: boolean
  requiredActions?: RealmRequiredAction[]
  browserFlow?: string
  authenticationFlows?: unknown[]
}

interface RealmRequiredAction {
  alias: string
  providerId: string
  enabled: boolean
  defaultAction: boolean
}

const root = resolve(__dirname, '..')
const realmText = readFileSync(resolve(__dirname, 'realm-ludinator.json'), 'utf8')
const realm: Realm = JSON.parse(realmText)
const user = (name: string): RealmUser => {
  const found = realm.users.find((u) => u.username === name)
  if (!found) throw new Error(`missing user ${name}`)
  return found
}

describe('Keycloak dev realm', () => {
  it('is the enabled ludinator realm with admin and staff roles', () => {
    expect(realm.realm).toBe('ludinator')
    expect(realm.enabled).toBe(true)
    expect(realm.roles.realm.map((r) => r.name).sort()).toEqual(['admin', 'staff'])
  })

  it('declares ludinator-web as a public PKCE client without direct grants', () => {
    const client = realm.clients.find((c) => c.clientId === 'ludinator-web')
    expect(client).toBeDefined()
    expect(client?.publicClient).toBe(true)
    expect(client?.standardFlowEnabled).toBe(true)
    expect(client?.directAccessGrantsEnabled).toBe(false)
    expect(client?.attributes['pkce.code.challenge.method']).toBe('S256')
    expect(client?.attributes['post.logout.redirect.uris']).toBe('+')
    expect(client?.redirectUris).toEqual(['http://localhost:5173/*', 'http://localhost:3000/*'])
    expect(client?.webOrigins).toEqual(['http://localhost:5173', 'http://localhost:3000'])
  })

  it('allows self-registration', () => {
    expect(realm.registrationAllowed).toBe(true)
  })

  it('speaks French only', () => {
    expect(realm.internationalizationEnabled).toBe(true)
    expect(realm.defaultLocale).toBe('fr')
    expect(realm.supportedLocales).toEqual(['fr'])
  })

  it('uses the e-mail as the username of new accounts, and keeps logging in by username', () => {
    expect(realm.registrationEmailAsUsername).toBe(true)
    expect(realm.loginWithEmailAllowed).toBe(true)
    expect(realm.duplicateEmailsAllowed).toBe(false)
    for (const name of ['admin', 'staff', 'visiteur']) expect(user(name).username).toBe(name)
  })

  it('declares ludinator-admin as a confidential service-account client', () => {
    const client = realm.clients.find((c) => c.clientId === 'ludinator-admin')
    expect(client).toBeDefined()
    expect(client?.publicClient).toBe(false)
    expect(client?.serviceAccountsEnabled).toBe(true)
    expect(client?.standardFlowEnabled).toBe(false)
    expect(client?.directAccessGrantsEnabled).toBe(false)
    expect(client?.secret).toBe('ludinator-admin-dev-secret')
  })

  it('gives the service account exactly view-realm, view-users and manage-users', () => {
    const sa = user('service-account-ludinator-admin')
    expect(sa.serviceAccountClientId).toBe('ludinator-admin')
    expect(sa.enabled).toBe(true)
    expect([...(sa.clientRoles?.['realm-management'] ?? [])].sort()).toEqual(['manage-users', 'view-realm', 'view-users'])
    expect(Object.keys(sa.clientRoles ?? {})).toEqual(['realm-management'])
  })

  it('gives each dev account its role', () => {
    expect(user('admin').realmRoles).toEqual(['admin'])
    expect(user('staff').realmRoles).toEqual(['staff'])
    expect(user('visiteur').realmRoles ?? []).toEqual([])
  })

  it('makes accounts ready to log in with a name in the token', () => {
    for (const name of ['admin', 'staff', 'visiteur']) {
      const u = user(name)
      expect(u.enabled).toBe(true)
      expect(u.emailVerified).toBe(true)
      expect(u.email).toMatch(/@example\.org$/)
      expect(u.firstName).not.toBe('')
      expect(u.lastName).not.toBe('')
      expect(u.credentials).toEqual([{ type: 'password', value: name, temporary: false }])
    }
  })

  it('declares Google with the client id from the environment and the secret from the vault', () => {
    const google = realm.identityProviders?.find((p) => p.alias === 'google')
    expect(google).toBeDefined()
    expect(google?.providerId).toBe('google')
    expect(google?.enabled).toBe(true)
    expect(google?.trustEmail).toBe(true)
    expect(google?.config.clientId).toBe('${GOOGLE_CLIENT_ID}')
    expect(google?.config.clientSecret).toBe('${vault.google-client-secret}')
    expect([undefined, 'first broker login']).toContain(google?.firstBrokerLoginFlowAlias)
  })

  it('declares Discord through the generic OAuth v2 provider', () => {
    const discord = realm.identityProviders?.find((p) => p.alias === 'discord')
    expect(discord).toBeDefined()
    expect(discord?.providerId).toBe('oauth2')
    expect(discord?.displayName).toBe('Discord')
    expect(discord?.enabled).toBe(true)
    expect(discord?.trustEmail).toBe(false)
    expect(discord?.firstBrokerLoginFlowAlias).toBe('first broker login')
    expect(discord?.config).toMatchObject({
      guiOrder: '1',
      authorizationUrl: 'https://discord.com/oauth2/authorize',
      tokenUrl: 'https://discord.com/api/oauth2/token',
      userInfoUrl: 'https://discord.com/api/users/@me',
      defaultScope: 'identify email',
      pkceEnabled: 'true',
      pkceMethod: 'S256',
      clientAuthMethod: 'client_secret_post',
      userIDClaim: 'id',
      userNameClaim: 'username',
      emailClaim: 'email',
    })
    expect(discord?.config.clientId).toBe('${DISCORD_CLIENT_ID}')
    expect(discord?.config.clientSecret).toBe('${vault.discord-client-secret}')
  })

  it('never guesses first or last name from Discord', () => {
    const discord = realm.identityProviders?.find((p) => p.alias === 'discord')
    // Unset, the generic provider falls back to default claims: each one must be pinned to a key Discord never sends.
    const discordClaims = ['username', 'global_name', 'id', 'email', 'name', 'given_name', 'family_name']
    for (const claim of ['givenNameClaim', 'familyNameClaim', 'fullNameClaim']) {
      const value = discord?.config[claim]
      expect(value, claim).toBeDefined()
      expect(value, claim).not.toBe('')
      expect(discordClaims, claim).not.toContain(value)
    }
  })

  it('Google stays, second', () => {
    const google = realm.identityProviders?.find((p) => p.alias === 'google')
    expect(google?.config.guiOrder).toBe('2')
  })

  it('no provider secret value in the realm', () => {
    expect(realmText).not.toMatch(/GOCSPX-/)
    const providers = realm.identityProviders ?? []
    expect(providers.length).toBeGreaterThanOrEqual(2)
    for (const provider of providers) {
      if (provider.config.clientSecret !== undefined) expect(provider.config.clientSecret, provider.alias).toMatch(/^\$\{vault\./)
    }
  })

  it('has no smtpServer (see the « Accepted dev risk » note in AGENTS.md before adding one)', () => {
    expect(
      (realm as { smtpServer?: unknown }).smtpServer,
      'The realm now has an smtpServer: re-check the Discord e-mail squatting risk first (AGENTS.md, « Accepted dev risk »): with SMTP, « verify existing account by e-mail » could link a victim\'s identity to the squatter\'s account.',
    ).toBeUndefined()
  })

  it('enables passkeys in the WebAuthn Passwordless policy', () => {
    expect(realm.webAuthnPolicyPasswordlessRpEntityName).toBe('Ludinator')
    expect(realm.webAuthnPolicyPasswordlessUserVerificationRequirement).toBe('required')
    expect(realm.webAuthnPolicyPasswordlessPasskeysEnabled).toBe(true)
  })

  it('the passwordless registration required action is enabled', () => {
    const action = realm.requiredActions?.find((a) => a.alias === 'webauthn-register-passwordless')
    expect(action?.providerId).toBe('webauthn-register-passwordless')
    expect(action?.enabled).toBe(true)
  })

  it('keeps every Keycloak 26.4 required action (a declared list replaces the defaults on import)', () => {
    expect((realm.requiredActions ?? []).map((a) => a.alias).sort()).toEqual([
      'CONFIGURE_RECOVERY_AUTHN_CODES', 'CONFIGURE_TOTP', 'TERMS_AND_CONDITIONS', 'UPDATE_EMAIL', 'UPDATE_PASSWORD',
      'UPDATE_PROFILE', 'VERIFY_EMAIL', 'VERIFY_PROFILE', 'delete_account', 'delete_credential', 'idp_link',
      'update_user_locale', 'webauthn-register', 'webauthn-register-passwordless',
    ])
  })

  it('never imposes a passkey: no default required action, no custom flow forcing WebAuthn', () => {
    expect((realm.requiredActions ?? []).filter((a) => a.defaultAction).map((a) => a.alias)).toEqual([])
    expect(realm.browserFlow ?? 'browser').toBe('browser')
    expect(realm.authenticationFlows ?? []).toEqual([])
  })

  it('uses the decided session lifetimes', () => {
    expect(realm.accessTokenLifespan).toBe(300)
    expect(realm.ssoSessionIdleTimeout).toBe(43200)
    expect(realm.ssoSessionMaxLifespan).toBe(86400)
  })
})

describe('docker-compose.yml', () => {
  const compose = readFileSync(resolve(root, 'docker-compose.yml'), 'utf8')

  it('imports the realm read-only into Keycloak', () => {
    expect(compose).toContain('quay.io/keycloak/keycloak:26.4')
    expect(compose).toContain('--import-realm')
    expect(compose).toContain('./keycloak/realm-ludinator.json:/opt/keycloak/data/import/realm-ludinator.json:ro')
  })

  it('publishes the host port from KEYCLOAK_PORT (default 8080), container port 8080', () => {
    expect(compose).toContain('"${KEYCLOAK_PORT:-8080}:8080"')
    expect(compose).not.toContain('"8080:8080"')
  })

  it('says the realm is for dev only', () => {
    expect(compose).toMatch(/dev only.*never import this realm in production/i)
  })
})
