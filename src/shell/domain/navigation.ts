export type ModuleId = 'crew' | 'fest'

export interface NavItem {
  readonly id: ModuleId
  readonly label: string
  readonly href: string
  readonly icon: 'users' | 'ticket'
}

export const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { id: 'crew', label: 'Crew', href: '/', icon: 'users' },
  { id: 'fest', label: 'Fest', href: '/fest.html', icon: 'ticket' },
]

const MODULE_BY_PATH: Readonly<Record<string, ModuleId>> = {
  '/': 'crew',
  '/index.html': 'crew',
  '/update.html': 'crew',
  '/fest.html': 'fest',
}

/** `pathname` is `location.pathname` (no query, no hash). */
export function activeModule(pathname: string): ModuleId | null {
  return Object.hasOwn(MODULE_BY_PATH, pathname) ? MODULE_BY_PATH[pathname]! : null
}
