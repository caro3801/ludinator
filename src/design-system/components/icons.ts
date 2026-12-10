import plus from '@phosphor-icons/core/assets/regular/plus.svg?raw'
import minus from '@phosphor-icons/core/assets/regular/minus.svg?raw'
import close from '@phosphor-icons/core/assets/regular/x.svg?raw'
import edit from '@phosphor-icons/core/assets/regular/pencil-simple.svg?raw'
import trash from '@phosphor-icons/core/assets/regular/trash.svg?raw'
import copy from '@phosphor-icons/core/assets/regular/copy.svg?raw'
import check from '@phosphor-icons/core/assets/regular/check.svg?raw'
import warning from '@phosphor-icons/core/assets/regular/warning.svg?raw'
import user from '@phosphor-icons/core/assets/regular/user.svg?raw'
import chevronDown from '@phosphor-icons/core/assets/regular/caret-down.svg?raw'
import undo from '@phosphor-icons/core/assets/regular/arrow-counter-clockwise.svg?raw'

export type IconName =
  | 'plus' | 'minus' | 'close' | 'edit' | 'trash' | 'copy'
  | 'check' | 'warning' | 'user' | 'chevron-down' | 'undo'

export const ICONS: Readonly<Record<IconName, string>> = {
  plus,
  minus,
  close,
  edit,
  trash,
  copy,
  check,
  warning,
  user,
  'chevron-down': chevronDown,
  undo,
}

export function isIconName(name: string): name is IconName {
  return Object.prototype.hasOwnProperty.call(ICONS, name)
}
