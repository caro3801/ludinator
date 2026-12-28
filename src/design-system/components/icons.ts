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
import users from '@phosphor-icons/core/assets/regular/users.svg?raw'
import ticket from '@phosphor-icons/core/assets/regular/ticket.svg?raw'
import userCircle from '@phosphor-icons/core/assets/regular/user-circle.svg?raw'
import wifiSlash from '@phosphor-icons/core/assets/regular/wifi-slash.svg?raw'
import info from '@phosphor-icons/core/assets/regular/info.svg?raw'
import discord from '@phosphor-icons/core/assets/regular/discord-logo.svg?raw'
import google from '@phosphor-icons/core/assets/regular/google-logo.svg?raw'
import search from '@phosphor-icons/core/assets/regular/magnifying-glass.svg?raw'
import sort from '@phosphor-icons/core/assets/regular/arrows-down-up.svg?raw'

export type IconName =
  | 'plus' | 'minus' | 'close' | 'edit' | 'trash' | 'copy'
  | 'check' | 'warning' | 'user' | 'chevron-down' | 'undo'
  | 'users' | 'ticket' | 'user-circle' | 'wifi-slash' | 'info'
  | 'discord' | 'google' | 'search' | 'sort'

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
  users,
  ticket,
  'user-circle': userCircle,
  'wifi-slash': wifiSlash,
  info,
  discord,
  google,
  search,
  sort,
}

export function isIconName(name: string): name is IconName {
  return Object.prototype.hasOwnProperty.call(ICONS, name)
}
