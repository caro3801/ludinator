// Page entry point for the shared shell: defines <app-shell> and applies the saved theme.
// ES imports are evaluated first, so <app-shell> is defined before initTheme() runs; nothing depends on that order.
import { initTheme } from '../design-system/index'
import './adapters/ui/AppShell'

initTheme()
