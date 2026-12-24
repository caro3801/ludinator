import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8')

/** Recipe lines of a Makefile target (tab-indented lines right after `target:`). */
function recipe(makefile: string, target: string): string[] {
  const lines = makefile.split('\n')
  const start = lines.findIndex((line) => line.startsWith(`${target}:`))
  if (start < 0) return []
  const body: string[] = []
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith('\t')) break
    body.push(line.trim())
  }
  return body
}

describe('Google secrets kept out of the repository', () => {
  const compose = read('docker-compose.yml')

  it('starts Keycloak with the file vault in /run/secrets', () => {
    expect(compose).toContain('--vault=file')
    expect(compose).toContain('--vault-dir=/run/secrets')
  })

  it('mounts the Google client secret as a compose secret', () => {
    expect(compose).toMatch(/^secrets:\s*\n\s+ludinator_google-client-secret:\s*\n\s+file: \.\/secrets\/ludinator_google-client-secret\s*$/m)
    expect(compose).toMatch(/^ {4}secrets:\s*\n\s+- ludinator_google-client-secret\s*$/m)
  })

  it('reads GOOGLE_CLIENT_ID from an optional .env.keycloak', () => {
    expect(compose).toMatch(/env_file:\s*\n\s+- path: \.env\.keycloak\s*\n\s+required: false/)
  })

  it('git-ignores .env.keycloak and secrets/, except the README', () => {
    const ignored = read('.gitignore').split('\n').map((line) => line.trim())
    expect(ignored).toContain('.env.keycloak')
    expect(ignored).toContain('secrets/*')
    expect(ignored).toContain('!secrets/README.md')
    expect(ignored.indexOf('!secrets/README.md')).toBeGreaterThan(ignored.indexOf('secrets/*'))
  })

  it('ships an example env file with an empty GOOGLE_CLIENT_ID', () => {
    expect(read('.env.keycloak.example')).toMatch(/^GOOGLE_CLIENT_ID=$/m)
  })

  it('documents the Google setup in secrets/README.md', () => {
    const readme = read('secrets/README.md')
    expect(readme).toContain('/realms/ludinator/broker/google/endpoint')
    expect(readme).toContain('ludinator_google-client-secret')
    expect(readme).toContain('.env.keycloak')
    expect(readme).toContain('chmod 600')
    expect(readme).toContain('docker compose down -v')
  })

  it('make keycloak creates the missing secret files before starting Keycloak', () => {
    const steps = recipe(read('Makefile'), 'keycloak')
    const up = steps.findIndex((line) => line.includes('docker compose up -d keycloak'))
    const secret = steps.findIndex((line) => line.includes('secrets/ludinator_google-client-secret'))
    const env = steps.findIndex((line) => line.includes('.env.keycloak.example') && line.includes('.env.keycloak'))
    expect(up).toBeGreaterThanOrEqual(0)
    expect(secret).toBeGreaterThanOrEqual(0)
    expect(env).toBeGreaterThanOrEqual(0)
    expect(secret).toBeLessThan(up)
    expect(env).toBeLessThan(up)
    expect(steps.join('\n')).toMatch(/chmod 600 secrets\/ludinator_google-client-secret/)
    expect(steps.join('\n')).toMatch(/\[ -f secrets\/ludinator_google-client-secret \]|test -f secrets\/ludinator_google-client-secret/)
    expect(steps.join('\n')).toMatch(/\[ -f \.env\.keycloak \]|test -f \.env\.keycloak/)
  })
})

describe('Discord secrets kept out of the repository', () => {
  const compose = read('docker-compose.yml')

  it('mounts the Discord client secret as a compose secret', () => {
    expect(compose).toMatch(/^ {2}ludinator_discord-client-secret:\s*\n\s+file: \.\/secrets\/ludinator_discord-client-secret\s*$/m)
    expect(compose).toMatch(/^ {4}secrets:\s*\n(\s+- .+\n)*\s+- ludinator_discord-client-secret\s*$/m)
  })

  it('ships an example env file with an empty DISCORD_CLIENT_ID', () => {
    expect(read('.env.keycloak.example')).toMatch(/^DISCORD_CLIENT_ID=$/m)
  })

  it('documents the Discord setup in secrets/README.md', () => {
    const readme = read('secrets/README.md')
    expect(readme).toContain('/realms/ludinator/broker/discord/endpoint')
    expect(readme).toContain('Discord Developer Portal')
    expect(readme).toContain('ludinator_discord-client-secret')
    expect(readme).toContain('DISCORD_CLIENT_ID')
    expect(readme).toMatch(/read -rs DISCORD_SECRET/)
    expect(readme).toMatch(/printf '%s' "\$DISCORD_SECRET" > secrets\/ludinator_discord-client-secret/)
    expect(readme).toMatch(/chmod 600 secrets\/ludinator_discord-client-secret/)
  })

  it('make keycloak creates the missing Discord secret file before starting Keycloak', () => {
    const steps = recipe(read('Makefile'), 'keycloak')
    const up = steps.findIndex((line) => line.includes('docker compose up -d keycloak'))
    const secret = steps.findIndex((line) => line.includes('secrets/ludinator_discord-client-secret'))
    expect(up).toBeGreaterThanOrEqual(0)
    expect(secret).toBeGreaterThanOrEqual(0)
    expect(secret).toBeLessThan(up)
    expect(steps.join('\n')).toMatch(/chmod 600 secrets\/ludinator_discord-client-secret/)
    expect(steps.join('\n')).toMatch(/\[ -f secrets\/ludinator_discord-client-secret \]|test -f secrets\/ludinator_discord-client-secret/)
  })

  it('make keycloak adds the missing DISCORD_CLIENT_ID line to an older .env.keycloak before starting', () => {
    const steps = recipe(read('Makefile'), 'keycloak')
    const up = steps.findIndex((line) => line.includes('docker compose up -d keycloak'))
    const copy = steps.findIndex((line) => line.includes('.env.keycloak.example'))
    const add = steps.findIndex((line) => line.includes("grep -q '^DISCORD_CLIENT_ID=' .env.keycloak") && line.includes('>> .env.keycloak'))
    expect(add).toBeGreaterThanOrEqual(0)
    expect(add).toBeGreaterThan(copy)
    expect(add).toBeLessThan(up)
  })
})
