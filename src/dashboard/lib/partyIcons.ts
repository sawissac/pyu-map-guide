import { IconCake, IconChristmasTree, IconConfetti, IconLamp, IconMicrophone2, IconSchool, IconToolsKitchen2, type TablerIcon } from '@tabler/icons-react'
import type { PartyThemeId } from '../../data/parties'

const ICONS: Record<PartyThemeId, TablerIcon> = {
  birthday: IconCake,
  concert: IconMicrophone2,
  lanterns: IconLamp,
  christmas: IconChristmasTree,
  market: IconToolsKitchen2,
  graduation: IconSchool,
}

/** The icon of a theme, or a general one for a theme that this version does not know. */
export const partyIcon = (theme: string | null): TablerIcon => ICONS[theme as PartyThemeId] ?? IconConfetti
