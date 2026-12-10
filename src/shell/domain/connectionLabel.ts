import type { ConnectionInfo } from '../ports/ConnectionStatusSource'

function actions(n: number): string {
  return n === 1 ? '1 action' : `${n} actions`
}

export function connectionLabel({ connected, queueLength }: ConnectionInfo): string | null {
  if (connected) return queueLength > 0 ? `Synchronisation — ${actions(queueLength)}` : null
  return queueLength > 0 ? `Hors ligne — ${actions(queueLength)} en attente` : 'Hors ligne'
}
