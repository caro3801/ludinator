export interface TokenVerifier {
  /** Resolves with the token claims, rejects if the token is invalid. */
  verify(token: string): Promise<unknown>
}
