import type { IconProps } from '@tabler/icons-react'
import { createElement } from 'react'
import { iconFor, type Signed } from '../lib/landmarkIcons'

type SignIconProps = IconProps & {
  /** The building it stands for. */
  of: Signed
}

/** The icon of a building: the one an admin chose, or else that of its use. */
export const SignIcon = ({ of, ...props }: SignIconProps) => createElement(iconFor(of), { 'aria-hidden': true, ...props })
