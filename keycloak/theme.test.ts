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

  it('Discord is the primary provider button, the others secondary, each with its logo', () => {
    for (const name of ['login.ftl', 'register.ftl']) {
      const loop = template(name).match(/<#list social\.providers as p>([\s\S]*?)<\/#list>/)?.[1] ?? ''
      const link = loop.match(/<a\b[^>]*id="social-\$\{p\.alias\}"[\s\S]*?<\/a>/)?.[0] ?? ''
      expect(link, name).toContain('class="ds-button ${(p.alias == "discord")?then("ds-button--primary", "ds-button--secondary")} ds-button--block"')
      // Decorative logo (the macro draws it aria-hidden), the label stays the button text.
      expect(link, name).toMatch(/<@layout\.icon name=p\.alias\s*\/>/)
      expect(link, name).toContain('msg("doLogInWithDiscord")')
      expect(link, name).toContain('msg("doLogInWithGoogle")')
      // Unknown provider: generic label with its own name, and no logo (the icon call is guarded).
      expect(link, name).toContain('msg("doLogInWithProvider", p.displayName!p.alias)')
      expect(link, name).toMatch(/<#if p\.alias == "discord" \|\| p\.alias == "google"><@layout\.icon name=p\.alias\s*\/><\/#if>/)
    }
  })

  it('the provider labels pin the spec copy', () => {
    expect(messages.get('doLogInWithDiscord')).toBe('Continuer avec Discord')
    expect(messages.get('doLogInWithGoogle')).toBe('Continuer avec Google')
  })

  it('template logos are the Phosphor ones', () => {
    const phosphor: Record<string, string> = {
      warning: 'warning', close: 'x', info: 'info', discord: 'discord-logo', google: 'google-logo',
    }
    const pathOf = (svg: string): string[] => [...svg.matchAll(/<path d="([^"]+)"/g)].map(m => m[1])
    const macro = template('template.ftl').match(/<#macro icon name>([\s\S]*?)<\/#macro>/)?.[1] ?? ''
    const branches = [...macro.matchAll(/<#(?:if|elseif) name = "([\w-]+)">(<svg[\s\S]*?<\/svg>)/g)]
      .map(m => [m[1], m[2]] as const)
    const fallback = macro.match(/<#else>(<svg[\s\S]*?<\/svg>)/)?.[1]
    if (fallback) branches.push(['info', fallback])
    expect(branches.map(([name]) => name).sort()).toEqual(Object.keys(phosphor).sort())
    for (const [name, svg] of branches) {
      const file = read(join(root, `node_modules/@phosphor-icons/core/assets/regular/${phosphor[name]}.svg`))
      expect(pathOf(svg), name).toEqual(pathOf(file))
      expect(svg, name).toContain('aria-hidden="true"')
    }
  })

  it('broker error messages are French, tu', () => {
    // Keys read live on Keycloak 26.4.7: Discord without client id (couldNotSend…), « Annuler » on Discord
    // (access_denied → access-denied-when-idp-auth), any other error or a failed code exchange (identityProviderUnexpected…),
    // and the other errors of the broker endpoint. The vous / straight apostrophe guards above cover them.
    for (const key of [
      'couldNotSendAuthenticationRequestMessage', 'access-denied-when-idp-auth', 'identityProviderUnexpectedErrorMessage',
      'identityProviderAuthenticationFailedMessage', 'unexpectedErrorRetrievingTokenMessage',
      'unexpectedErrorHandlingResponseMessage', 'unexpectedErrorHandlingRequestMessage',
      'identityProviderMissingStateMessage', 'identityProviderMissingCodeOrErrorMessage',
    ]) expect(messages.has(key), key).toBe(true)
    // Shared by every provider and without argument: it must not name one.
    expect(messages.get('identityProviderUnexpectedErrorMessage')).not.toMatch(/Google|Discord/)
    expect(messages.get('access-denied-when-idp-auth')).toContain('{0}')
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
    // account linking override) and the server messages shown on our pages: Keycloak's own French says vous.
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

describe('passkey error messages', () => {
  // Keycloak fills {0} with its raw detail, in English (« Device already exists with the same name »).
  it('never show the raw detail of Keycloak', () => {
    const withDetail = [...messages].filter(([key, value]) => key.startsWith('webauthn-error') && value.includes('{0}')).map(([key]) => key)
    expect(withDetail).toEqual([])
  })

  // The name prompt suggests « Passkey » every time: a second device with the default name is refused.
  it('suggest another name when a passkey cannot be added', () => {
    expect(messages.get('webauthn-error-registration')).toBe('La passkey n’a pas pu être ajoutée. Si tu as déjà une passkey avec ce nom, choisis-en un autre.')
  })
})

describe('spacing comes from the layout bricks', () => {
  const css = () => read(join(login, 'resources/css/login.css'))
  it('login.css declares no vertical margin but the list resets', () => {
    const margins = [...css().replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/margin[\w-]*:\s*([^;]+);/g)].map(m => m[1].trim())
    expect(margins.filter(value => value !== '0')).toEqual([])
  })
  it('the page, its forms and its button groups are stacks', () => {
    expect(template('template.ftl')).toContain('<main class="ds-page ds-stack kc-login__page">')
    for (const [name, id] of [['login.ftl', 'kc-form-login'], ['register.ftl', 'kc-register-form'],
      ['idp-review-user-profile.ftl', 'kc-idp-review-profile-form'], ['login-update-profile.ftl', 'kc-update-profile-form']]) {
      expect(template(name), name).toContain(`<form id="${id}" class="ds-stack"`)
    }
    for (const name of templates) expect(template(name), name).not.toContain('kc-login__actions')
  })
  it('its lists keep no gap of their own (login.css loads last and would win)', () => {
    for (const name of ['providers', 'authenticators']) expect(css()).not.toMatch(new RegExp(`\\.kc-login__${name}\\s*\\{[^}]*gap:`))
  })
  it('a long e-mail used as username wraps', () => {
    expect(css()).toMatch(/\.kc-login__username\s*\{[^}]*overflow-wrap:\s*anywhere/)
  })
  it('a form holding only hidden inputs takes no gap', () => {
    expect(css()).toMatch(/\.ds-stack > form:not\(:has\(:not\(\[type="hidden"\]\)\)\)\s*\{\s*display:\s*none/)
  })
  it('the sign-out page is ours: a stack with the message, the button and the way back', () => {
    const page = template('logout-confirm.ftl')
    expect(page).toContain('<div id="kc-logout-confirm" class="ds-stack">')
    for (const part of ['msg("logoutConfirmHeader")', 'name="session_code" value="${logoutConfirm.code}"', 'action="${url.logoutConfirmAction}"', 'name="confirmLogout"', 'msg("doLogout")', 'msg("backToApplication")', '!logoutConfirm.skipLink']) expect(page).toContain(part)
  })
})
