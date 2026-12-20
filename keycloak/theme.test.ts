import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const login = resolve(__dirname, 'themes/ludinator/login')
const read = (path: string): string => readFileSync(path, 'utf8')

const templates = (existsSync(login) ? readdirSync(login) : []).filter(name => name.endsWith('.ftl')).sort()
const template = (name: string): string => read(join(login, name))

/** key=value lines of a .properties file (no continuation lines in ours). */
function properties(path: string): Map<string, string> {
  if (!existsSync(path)) return new Map()
  const entries = read(path).split('\n')
    .filter(line => line.trim() !== '' && !/^\s*[#!]/.test(line))
    .map(line => {
      const at = line.indexOf('=')
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()] as const
    })
  return new Map(entries)
}

const messages = properties(join(login, 'messages/messages_fr.properties'))

/** Keys passed literally to msg(…) / advancedMsg(…), with either quote, with or without arguments. */
const usedKeys = (ftl: string): string[] =>
  [...ftl.matchAll(/\b(?:msg|advancedMsg)\(\s*(["'])([\w.-]+)\1\s*[,)]/g)].map(m => m[2])

/** Literal text left once FreeMarker comments, scripts, directives, interpolations and HTML tags are removed. */
function literalText(ftl: string): string {
  let text = ftl
    .replace(/<#--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<\/?[#@](?:->|[^>])*>/g, '')
  for (let previous = ''; previous !== text;) {
    previous = text
    text = text.replace(/\$\{[^{}]*\}/g, '')
  }
  return text.replace(/<[^>]*>/g, '').trim()
}

describe('ludinator login theme', () => {
  it('rewrites the pages of the spec', () => {
    expect(templates).toEqual(expect.arrayContaining([
      'template.ftl', 'login.ftl', 'register.ftl', 'user-profile-commons.ftl',
      'idp-review-user-profile.ftl', 'login-update-profile.ftl',
      'login-idp-link-confirm.ftl', 'login-idp-link-email.ftl',
      'webauthn-register.ftl', 'webauthn-authenticate.ftl', 'error.ftl', 'info.ftl',
    ]))
  })

  it('declares the theme with our stylesheets and French only', () => {
    const theme = properties(join(login, 'theme.properties'))
    expect(['base', 'keycloak.v2']).toContain(theme.get('parent'))
    expect(theme.get('styles')).toBe('css/ds.css css/login.css')
    expect(theme.get('locales')).toBe('fr')
    expect(theme.get('stylesCommon') ?? '').toBe('')
  })

  it('has no style attribute in any template', () => {
    const offenders = templates.filter(name => /\sstyle\s*=/.test(template(name)))
    expect(offenders).toEqual([])
  })

  it('every msg key used by a template exists in messages_fr.properties', () => {
    const missing = templates.flatMap(name => usedKeys(template(name)).filter(key => !messages.has(key)).map(key => `${name}: ${key}`))
    expect(missing).toEqual([])
  })

  it('the msg key check sees both quotes and calls with arguments', () => {
    expect(usedKeys(`\${msg("a")} \${msg('b')} \${msg("c", x)} \${kcSanitize(msg("d"))?no_esc} \${msg("\${dynamic}")}`))
      .toEqual(['a', 'b', 'c', 'd'])
  })

  it('the literal text check ignores markup and catches a hard-coded word', () => {
    expect(literalText('<#if a -> b><p class="x" <#if y>hidden</#if>>${msg("k")} ${kcSanitize(msg("${h}"))?no_esc}</p></#if>')).toBe('')
    expect(literalText('<p>${msg("k")} Bonjour</p>')).toBe('Bonjour')
  })

  it('every displayed text comes from messages_fr.properties (no literal text in a template)', () => {
    const offenders = templates
      .map(name => [name, literalText(template(name))] as const)
      .filter(([, text]) => !/^[\s\p{P}]*$/u.test(text))
      .map(([name, text]) => `${name}: ${text.slice(0, 80)}`)
    expect(offenders).toEqual([])
  })

  it('login shows « Continuer avec Google » before the e-mail form', () => {
    const ftl = template('login.ftl')
    const providers = ftl.indexOf('<#list social.providers as')
    expect(providers).toBeGreaterThanOrEqual(0)
    expect(providers).toBeLessThan(ftl.indexOf('<form id="kc-form-login"'))
  })

  it('register also offers Google before its form', () => {
    const ftl = template('register.ftl')
    const providers = ftl.indexOf('<#list social.providers as')
    expect(providers).toBeGreaterThanOrEqual(0)
    expect(providers).toBeLessThan(ftl.indexOf('<form id="kc-register-form"'))
  })

  it('login keeps the passkey blocks of the original template', () => {
    // Identifiers of the passkey support in the Keycloak 26.4 base/keycloak.v2 login.ftl.
    const ftl = template('login.ftl')
    for (const needle of [
      '<#import "passkeys.ftl" as passkeys>',
      '<@passkeys.conditionalUIData />',
      "autocomplete=\"${(enableWebAuthnConditionalUI?has_content)?then('username webauthn', 'username')}\"",
      'id="id-hidden-input" name="credentialId"',
      '<#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if>',
    ]) expect(ftl).toContain(needle)
    // The parent macro draws its button with these classes: they must map to the design system.
    const theme = properties(join(login, 'theme.properties'))
    expect(theme.get('kcButtonSecondaryClass')).toBe('ds-button ds-button--secondary')
    expect(theme.get('kcButtonBlockClass')).toBe('ds-button--block')
  })

  it('webauthn-register offers « Ajouter une passkey » and « Plus tard » (cancel of the app action)', () => {
    const ftl = template('webauthn-register.ftl')
    expect(ftl).toMatch(/id="registerWebAuthn">\$\{msg\("doAddPasskey"\)\}</)
    // « Plus tard » posts cancel-aia: Keycloak only honours it for an app-initiated action, never blocks.
    expect(ftl).toMatch(/name="cancel-aia" value="true">\$\{msg\("doLater"\)\}</)
    expect(ftl).not.toContain('msg("doCancel")')
  })

  it('the French texts pin the spec copy', () => {
    const values = new Set(messages.values())
    for (const copy of [
      'Continuer avec Google', 'Se connecter', 'Se connecter avec une passkey', 'Créer un compte',
      'E-mail ou identifiant', 'Mot de passe', 'Prénom', 'Nom',
      'Se connecter avec Face ID ou ton empreinte la prochaine fois ?', 'Ajouter une passkey', 'Plus tard',
    ]) expect(values, copy).toContain(copy)
    expect(messages.get('webauthn-doAuthenticate')).toBe('Se connecter avec une passkey')
    expect(messages.get('firstName')).toBe('Prénom')
    expect(messages.get('lastName')).toBe('Nom')
  })

  it('writes apostrophes as ’ (a straight quote is eaten by MessageFormat)', () => {
    const offenders = [...messages].filter(([, value]) => value.includes("'")).map(([key]) => key)
    expect(offenders).toEqual([])
  })

  it('says tu, never vous, in every French text', () => {
    const offenders = [...messages].filter(([, value]) => /\b(vous|votre|vos)\b/i.test(value)).map(([key]) => key)
    expect(offenders).toEqual([])
  })

  it('overrides in French tutoiement the texts of the parent pages reachable in our flows', () => {
    // Parent pages kept as is (forgotten / updated password, page expired, login-username, WebAuthn error,
    // account linking override, logout) and the server messages shown on our pages: Keycloak's own French says vous.
    const reachable = [
      'emailForgotTitle', 'emailInstruction', 'emailInstructionUsername', 'pageExpiredTitle', 'pageExpiredMsg1',
      'pageExpiredMsg2', 'updatePasswordTitle', 'passwordNew', 'showPassword', 'hidePassword',
      'identity-provider-login-label', 'logoutOtherSessions', 'webauthn-error-title', 'doTryAgain',
      'webauthn-error-registration', 'webauthn-error-api-get', 'webauthn-error-different-user',
      'webauthn-error-auth-verification', 'webauthn-error-register-verification', 'webauthn-error-user-not-found',
      'confirmOverrideIdpContinue', 'confirmOverrideIdpTitle', 'federatedIdentityConfirmOverrideMessage',
      'loginChooseAuthenticator', 'doLogout', 'logoutConfirmHeader', 'logoutConfirmTitle', 'successLogout',
      'missingUsernameMessage', 'updateProfileMessage', 'updatePasswordMessage', 'resetPasswordMessage',
      'linkIdpMessage', 'emailSentMessage', 'accountUpdatedMessage', 'accountPasswordUpdatedMessage',
      'identityProviderLinkSuccess', 'alreadyLoggedIn', 'differentUserAuthenticated', 'confirmAccountLinking',
      'confirmAccountLinkingBody', 'linkIdpActionMessage', 'requiredAction.UPDATE_PASSWORD',
      'requiredAction.UPDATE_PROFILE', 'requiredAction.VERIFY_EMAIL', 'requiredAction.webauthn-register',
      'requiredAction.webauthn-register-passwordless', 'invalidCodeMessage', 'federatedIdentityUnavailableMessage',
      'federatedIdentityUnmatchedEssentialClaimMessage', 'readOnlyUsernameMessage', 'reauthenticate',
      'passkey-autofill-select', 'passkey-login-title', 'passkey-available-authenticators', 'webauthn-display-name',
      'webauthn-passwordless-display-name', 'webauthn-help-text', 'webauthn-passwordless-help-text',
      'password-help-text', 'auth-username-password-form-help-text', 'auth-username-form-help-text',
      'idp-username-password-form-help-text', 'idp-email-verification-help-text', 'emailVerifyTitle',
      'emailVerifyInstruction1', 'emailVerifyInstruction2', 'emailVerifyInstruction3', 'emailVerifyInstruction4',
      'emailVerifyResend', 'emailVerifySend', 'emailVerifiedMessage', 'emailVerifiedAlreadyMessage',
      'staleEmailVerificationLink', 'termsTitle', 'termsText', 'acceptTerms', 'doAccept', 'doDecline',
      'termsAcceptanceRequired', 'invalidPasswordMinLengthMessage', 'invalidPasswordExistingMessage',
    ]
    expect(reachable.filter(key => !messages.has(key))).toEqual([])
  })

  it('gives standalone links and check rows the 44 px target', () => {
    const css = read(join(login, 'resources/css/login.css'))
    for (const selector of ['.kc-login__link a', '#reset-login', '.kc-login__option']) {
      const escaped = selector.replace(/[.#]/g, m => `\\${m}`)
      const rule = css.match(new RegExp(`(?:^|[},])\\s*${escaped}\\s*[,{][^}]*\\}`, 'm'))?.[0] ?? ''
      expect(rule, selector).toMatch(/min-block-size:\s*var\(--target-min\)/)
    }
  })

  it('makes the whole check row the target: the box sits inside its label', () => {
    for (const name of ['login.ftl', 'user-profile-commons.ftl']) {
      expect(template(name), name).toMatch(/<label class="kc-login__option">\s*<input/)
    }
  })

  it('has its layout stylesheet next to the generated design-system one', () => {
    expect(existsSync(join(login, 'resources/css/login.css'))).toBe(true)
    expect(existsSync(join(login, 'resources/css/ds.css'))).toBe(true)
  })
})

describe('realm and compose use the theme', () => {
  it('the realm logs in with the ludinator theme', () => {
    const realm = JSON.parse(read(join(__dirname, 'realm-ludinator.json'))) as { loginTheme?: string }
    expect(realm.loginTheme).toBe('ludinator')
  })

  it('compose mounts the themes read-only', () => {
    expect(read(join(root, 'docker-compose.yml'))).toContain('- ./keycloak/themes:/opt/keycloak/themes:ro')
  })
})
