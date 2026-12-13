import type { Role } from '../../../shared/auth/role'

/** Who issues a command: the connected account's Keycloak `sub` and its role. */
export interface Actor {
  id: string
  role: Role
}
