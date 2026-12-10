import { tokens as defaultTokens, type Tokens } from './tokens'

const HEADER = '/* Généré par npm run tokens — ne pas modifier */'

const declarations = (entries: Record<string, string>, indent: string): string =>
  Object.entries(entries)
    .map(([name, value]) => `${indent}--${name}: ${value};`)
    .join('\n')

export function generateCss(t: Tokens = defaultTokens): string {
  const normal = declarations({ ...t.scale, ...t.themes.normal }, '  ')
  const contrast = (indent: string) => declarations(t.themes.contrast, indent)
  return [
    HEADER,
    `:root {\n${normal}\n}`,
    `:root[data-theme="contrast"] {\n${contrast('  ')}\n}`,
    `@media (prefers-contrast: more) {\n  :root:not([data-theme="normal"]) {\n${contrast('    ')}\n  }\n}`,
  ].join('\n\n') + '\n'
}
