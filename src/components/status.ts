import type { ReadStatus } from '../lib/books'
import type { IconName } from './Icon'

export const STATUS_OPTIONS: [ReadStatus, string, IconName, string][] = [
  ['unread', 'To read', 'bookmark', 'On the pile'],
  ['reading', 'Reading', 'open', 'In progress'],
  ['read', 'Read', 'check', 'Finished'],
]
