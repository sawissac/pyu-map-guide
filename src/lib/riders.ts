import { IconBallFootball, IconFeather, IconGenderMale, IconGenderFemale } from '@tabler/icons-react'

/** Who can be taken exploring, for the pickers. */
export const RIDERS = [
  { id: 'ball' as const, label: 'Ball', icon: IconBallFootball },
  { id: 'bird' as const, label: 'Bird', icon: IconFeather },
  { id: 'boy' as const, label: 'Boy', icon: IconGenderMale },
  { id: 'girl' as const, label: 'Girl', icon: IconGenderFemale },
]
