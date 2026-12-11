import { CommandDispatcher } from './CommandDispatcher'
import { EventStore } from './EventStore'
import { Server, ServerWebSocket } from 'bun'
import { ResetModule } from './application/usecases/ResetModule'
import { ConnectionGateway, WEBSOCKET_LIMITS, type ConnectionData } from './ConnectionGateway'
import { readAuthConfig, publicAuthConfig } from './auth/authConfig'
import { createJoseTokenVerifier } from './auth/adapters/JoseTokenVerifier'
import { KeycloakUserDirectory } from './accounts/adapters/KeycloakUserDirectory'
import { createAccountsRoutes } from './accounts/accountsRoutes'

const port = parseInt(process.env.PORT || '3000')
const dbPath = process.env.RAILWAY_VOLUME_MOUNT_PATH
  ? `${process.env.RAILWAY_VOLUME_MOUNT_PATH}/ludinator.db`
  : 'ludinator.db'

// Log et vérification du chemin de la DB
import { existsSync, accessSync, constants } from 'node:fs'
import { dirname } from 'node:path'

const dbDir = dirname(dbPath)
console.log(`[DB] Attempting path: ${dbPath}`)
console.log(`[DB] Directory exists: ${existsSync(dbDir)}`)

let finalDbPath = dbPath
if (!existsSync(dbDir)) {
  finalDbPath = 'ludinator.db'
  console.log(`[DB] Directory does not exist, falling back to: ${finalDbPath}`)
} else {
  try {
    accessSync(dbDir, constants.R_OK | constants.W_OK)
    console.log(`[DB] Directory has read/write permissions`)
  } catch (err) {
    finalDbPath = 'ludinator.db'
    console.log(`[DB] No read/write permissions on ${dbDir}, falling back to: ${finalDbPath}`)
  }
}
console.log(`[DB] Final path: ${finalDbPath}`)

// Initialiser EventStore avec la base partagée
const eventStore = new EventStore(finalDbPath)

const dispatcher = new CommandDispatcher(eventStore)
const resetModule = new ResetModule(eventStore)
const authConfig = readAuthConfig(process.env)
const verifier = createJoseTokenVerifier(authConfig)
if (authConfig.admin === null) console.log('[accounts] KEYCLOAK_ADMIN_CLIENT_SECRET absent: comptes désactivés')
const accountsRoutes = createAccountsRoutes({
  verifier,
  directory: authConfig.admin
    ? new KeycloakUserDirectory({
        url: authConfig.url,
        realm: authConfig.realm,
        clientId: authConfig.admin.clientId,
        clientSecret: authConfig.admin.clientSecret,
      })
    : null,
})
const gateway = new ConnectionGateway({
  verifier,
  dispatcher,
  resetModule: module => resetModule.execute(module),
})

const server = Bun.serve<ConnectionData>({
  port,
  hostname: '0.0.0.0',
  async fetch(req: Request, server: Server<ConnectionData>): Promise<Response | undefined> {
    // Check if this is a WebSocket upgrade request
    const upgradeHeader = req.headers.get('upgrade')
    const isWebSocketUpgrade = upgradeHeader?.toLowerCase() === 'websocket'
    const url = new URL(req.url)
    
    if (isWebSocketUpgrade && url.pathname === '/ws' && server.upgrade(req, { data: { identity: null } })) {
      return undefined
    }

    if (req.method === 'GET' && url.pathname === '/auth-config.json') {
      return Response.json(publicAuthConfig(authConfig), { headers: { 'Cache-Control': 'no-store' } })
    }

    const accountsResponse = await accountsRoutes(req)
    if (accountsResponse !== null) return accountsResponse

    // The editing page is gone: `/` is editable for admins, read-only for staff.
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/update.html') {
      return new Response(null, { status: 301, headers: { Location: '/' } })
    }

    // Serve static files from dist/
    if (req.method === 'GET') {
      const filePath = `dist${url.pathname === '/' ? '/index.html' : url.pathname}`
      try {
        const file = Bun.file(filePath)
        if (await file.exists()) {
          return new Response(file)
        }
      } catch {
        // File not found, fall through
      }
    }
    return new Response('ludinator server', { status: 200 })
  },
  websocket: {
    ...WEBSOCKET_LIMITS,
    open(ws: ServerWebSocket<ConnectionData>): void {
      gateway.open(ws)
    },
    async message(ws: ServerWebSocket<ConnectionData>, raw: string | Buffer<ArrayBufferLike>): Promise<void> {
      await gateway.message(ws, raw)
    },
    close(ws: ServerWebSocket<ConnectionData>): void {
      gateway.close(ws)
    },
  },
})

console.log(`ludinator server running on ws://0.0.0.0:${port}`)

export { server }
