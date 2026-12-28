import { shortDay } from '../edition/shortDay'
import { el, icon } from './dom'

export interface DayChips {
  root: HTMLElement
  /** The festival days (buttons rebuilt only if they change: the focus stays) and the pressed ones. */
  sync(names: readonly string[], pressed: ReadonlySet<string>): void
}

/** The days as one joined block, several can be on. `onChange` gets the wanted days; the owner syncs them back. */
export function dayChips(onChange: (days: ReadonlySet<string>) => void): DayChips {
  const root = el('div', 'ds-chips ds-chips--joined')
  root.setAttribute('role', 'group')
  root.setAttribute('aria-label', 'Jours')
  root.hidden = true // no day yet: an empty group would take a gap in the toolbar
  let shown = ''
  let current: ReadonlySet<string> = new Set()
  return {
    root,
    sync(names, pressed) {
      current = pressed
      if (names.join('|') !== shown) {
        shown = names.join('|')
        root.hidden = names.length === 0
        root.replaceChildren(...names.map(name => {
          const chip = el('button', 'ds-chip', shortDay(name))
          chip.type = 'button'
          chip.dataset.day = name
          chip.setAttribute('aria-label', name.charAt(0).toUpperCase() + name.slice(1))
          chip.addEventListener('click', () => {
            const days = new Set(current)
            if (!days.delete(name)) days.add(name)
            onChange(days)
          })
          return chip
        }))
      }
      for (const chip of root.querySelectorAll('button')) chip.setAttribute('aria-pressed', String(pressed.has(chip.dataset.day!)))
    },
  }
}

export interface SearchBox { root: HTMLElement; input: HTMLInputElement }

/** Search field with its icon: `name` for screen readers, `placeholder` as the visible hint. */
export function searchBox(name: string, placeholder: string, onInput: (text: string) => void): SearchBox {
  const input = el('input', 'ds-field__input')
  input.type = 'search'
  input.placeholder = placeholder
  input.setAttribute('aria-label', name)
  input.addEventListener('input', () => onInput(input.value))
  return { root: el('div', 'ds-search', icon('search'), input), input }
}
