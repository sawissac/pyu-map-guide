import { IconGenderMale, IconGenderFemale } from '@tabler/icons-react'

/** Who can be taken exploring, for the pickers. */
export const RIDERS = [
  { id: 'boy' as const, label: 'Boy', icon: IconGenderMale },
  { id: 'girl' as const, label: 'Girl', icon: IconGenderFemale },
]
