function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value !== ''
}

/**
 * Name shown for a signed-in account: `name`, else `preferred_username`, else `sub`
 * (empty strings are skipped). One rule for the server identity and the client user.
 */
export function displayNameFromClaims(claims: { sub: string; name?: unknown; preferred_username?: unknown }): string {
  if (nonEmpty(claims.name)) return claims.name
  if (nonEmpty(claims.preferred_username)) return claims.preferred_username
  return claims.sub
}
