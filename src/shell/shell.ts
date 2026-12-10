// Page entry point for the shared shell: apply the saved theme as early as possible, then define <app-shell>.
import { initTheme } from '../design-system/index'
import './adapters/ui/AppShell'

initTheme()
