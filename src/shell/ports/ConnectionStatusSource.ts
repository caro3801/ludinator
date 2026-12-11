import type { ConnectionInfo } from '../domain/connectionLabel'

export type { ConnectionInfo }

export interface ConnectionStatusSource {
  onConnectionChange(callback: (info: ConnectionInfo) => void): void
}
