import { initTheme } from '../index'
import { renderCatalogue } from './catalogue'

initTheme()
renderCatalogue(document.querySelector('main') as HTMLElement)
