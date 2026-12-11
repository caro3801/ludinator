import { describe, it, expect, beforeAll } from 'vitest'
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT, type JWTVerifyGetKey, type CryptoKey } from 'jose'
import { JoseTokenVerifier } from './JoseTokenVerifier'

const ISSUER = 'http://localhost:8080/realms/ludinator'
const CLIENT = 'ludinator-web'

let privateKey: CryptoKey
let otherKey: CryptoKey
let keys: JWTVerifyGetKey
let verifier: JoseTokenVerifier

async function sign(
  claims: Record<string, unknown>,
  opts: { key?: CryptoKey; issuer?: string; exp?: string | number | null } = {},
) {
  const jwt = new SignJWT({ typ: 'Bearer', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(opts.issuer ?? ISSUER)
    .setIssuedAt()
  if (opts.exp !== null) jwt.setExpirationTime(opts.exp ?? '5m')
  return jwt.sign(opts.key ?? privateKey)
}

describe('JoseTokenVerifier', () => {
  beforeAll(async () => {
    const pair = await generateKeyPair('RS256')
    privateKey = pair.privateKey
    otherKey = (await generateKeyPair('RS256')).privateKey
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }
    keys = createLocalJWKSet({ keys: [jwk] })
    verifier = new JoseTokenVerifier({ issuer: ISSUER, clientId: CLIENT, keys })
  })

  it('returns the claims of a valid token', async () => {
    const claims = (await verifier.verify(await sign({ azp: CLIENT, sub: 'u1' }))) as Record<string, unknown>
    expect(claims.sub).toBe('u1')
    expect(claims.azp).toBe(CLIENT)
  })

  it('rejects a token signed by another key', async () => {
    await expect(verifier.verify(await sign({ azp: CLIENT }, { key: otherKey }))).rejects.toThrow()
  })

  it('rejects a wrong issuer', async () => {
    await expect(verifier.verify(await sign({ azp: CLIENT }, { issuer: 'http://evil/realms/x' }))).rejects.toThrow()
  })

  it('rejects a different azp', async () => {
    await expect(verifier.verify(await sign({ azp: 'other-client' }))).rejects.toThrow()
  })

  it('rejects a missing azp', async () => {
    await expect(verifier.verify(await sign({}))).rejects.toThrow()
  })

  it('rejects an expired token', async () => {
    const past = Math.floor(Date.now() / 1000) - 3600
    await expect(verifier.verify(await sign({ azp: CLIENT }, { exp: past }))).rejects.toThrow()
  })

  it('tolerates 30 s of clock skew on exp, not more', async () => {
    const now = Math.floor(Date.now() / 1000)
    await expect(verifier.verify(await sign({ azp: CLIENT }, { exp: now - 10 }))).resolves.toBeDefined()
    await expect(verifier.verify(await sign({ azp: CLIENT }, { exp: now - 60 }))).rejects.toThrow()
  })

  it('tolerates 30 s of clock skew on nbf, not more', async () => {
    const now = Math.floor(Date.now() / 1000)
    await expect(verifier.verify(await sign({ azp: CLIENT, nbf: now + 10 }))).resolves.toBeDefined()
    await expect(verifier.verify(await sign({ azp: CLIENT, nbf: now + 60 }))).rejects.toThrow()
  })

  it.each(['ID', 'Refresh', 'Offline'])('rejects a token of typ %s', async (typ) => {
    await expect(verifier.verify(await sign({ azp: CLIENT, typ }))).rejects.toThrow()
  })

  it('rejects a token without typ', async () => {
    await expect(verifier.verify(await sign({ azp: CLIENT, typ: undefined }))).rejects.toThrow()
  })

  it('rejects a token without exp', async () => {
    await expect(verifier.verify(await sign({ azp: CLIENT }, { exp: null }))).rejects.toThrow()
  })

  it('rejects an arbitrary string', async () => {
    await expect(verifier.verify('not-a-jwt')).rejects.toThrow()
  })

  it('rejects an unsigned (alg none) token', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const token = `${b64({ alg: 'none' })}.${b64({ iss: ISSUER, azp: CLIENT, exp: 9999999999 })}.`
    await expect(verifier.verify(token)).rejects.toThrow()
  })

  it('rejects an HS256 token', async () => {
    const hs = await new SignJWT({ azp: CLIENT })
      .setProtectedHeader({ alg: 'HS256', kid: 'k1' })
      .setIssuer(ISSUER)
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('a-shared-secret-of-sufficient-length-32'))
    await expect(verifier.verify(hs)).rejects.toThrow()
  })
})
