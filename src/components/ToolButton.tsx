import type { TablerIcon } from '@tabler/icons-react'
import type { ComponentProps } from 'react'
import './ToolButton.css'

type ToolButtonProps = Omit<ComponentProps<'button'>, 'children' | 'className'> & {
  /** Name of the button, and what its tooltip says. */
  label: string
  icon: TablerIcon
  /** Icon to turn into while the button is on, such as a cross that closes what it opened. */
  activeIcon?: TablerIcon
  active?: boolean
  /** Side its name slides out on. The left, unless the button stands at the left edge. */
  tipSide?: 'left' | 'right'
}

type ToolLinkProps = Omit<ComponentProps<'a'>, 'children' | 'className'> & Pick<ToolButtonProps, 'label' | 'icon' | 'tipSide'>

/** The same for what leads to another page. */
export function ToolLink({ label, icon: Icon, tipSide = 'left', ...props }: ToolLinkProps) {
  return (
    <a className={tipSide === 'right' ? 'tool-button tool-button--tip-right' : 'tool-button'} aria-label={label} {...props}>
      <Icon className="tool-button__icon" stroke={1.75} aria-hidden="true" />
      <span className="tool-button__tip" aria-hidden="true">
        {label}
      </span>
    </a>
  )
}

/** Round button with an icon only. Its name slides out beside it on hover and on keyboard focus. */
export function ToolButton({ label, icon: Icon, activeIcon: ActiveIcon, active = false, tipSide = 'left', ...props }: ToolButtonProps) {
  const className = [
    'tool-button',
    active && 'tool-button--active',
    ActiveIcon && 'tool-button--swapping',
    tipSide === 'right' && 'tool-button--tip-right',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button type="button" className={className} aria-label={label} {...props}>
      <Icon className="tool-button__icon" stroke={1.75} aria-hidden="true" />
      {ActiveIcon && <ActiveIcon className="tool-button__icon tool-button__icon--alternate" stroke={1.75} aria-hidden="true" />}
      <span className="tool-button__tip" aria-hidden="true">
        {label}
      </span>
    </button>
  )
}
