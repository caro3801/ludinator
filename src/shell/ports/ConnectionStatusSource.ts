export interface ConnectionInfo {
  connected: boolean
  queueLength: number
}

export interface ConnectionStatusSource {
  onConnectionChange(callback: (info: ConnectionInfo) => void): void
}
