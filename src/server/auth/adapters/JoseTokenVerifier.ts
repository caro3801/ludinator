import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import type { TokenVerifier } from '../ports/TokenVerifier'
import type { AuthConfig } from '../authConfig'

/** Tolerated clock difference between Keycloak and this server, in seconds. */
export const CLOCK_TOLERANCE_SECONDS = 30

export interface JoseTokenVerifierOptions {
  issuer: string
  clientId: string
  keys: JWTVerifyGetKey
}

export class JoseTokenVerifier implements TokenVerifier {
  constructor(private readonly opts: JoseTokenVerifierOptions) {}

  async verify(token: string): Promise<unknown> {
    // No audience check: Keycloak access tokens usually carry aud=account. We bind to the client via azp.
    const { payload } = await jwtVerify(token, this.opts.keys, {
      issuer: this.opts.issuer,
      algorithms: ['RS256'],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      requiredClaims: ['exp'],
    })
    if (payload.azp !== this.opts.clientId) throw new Error('Unexpected authorized party (azp)')
    // Keycloak access tokens carry typ=Bearer; ID, Refresh and Offline tokens must not be accepted.
    if (payload.typ !== 'Bearer') throw new Error('Not an access token (typ)')
    return payload
  }
}

export function createJoseTokenVerifier(c: AuthConfig): JoseTokenVerifier {
  return new JoseTokenVerifier({
    issuer: c.issuer,
    clientId: c.clientId,
    keys: createRemoteJWKSet(new URL(c.jwksUrl)),
  })
}
