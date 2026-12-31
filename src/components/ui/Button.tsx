import type { ComponentProps } from 'react'
import { BUTTON_VARIANTS, cx, type ButtonVariant } from './styles'

type ButtonProps = ComponentProps<'button'> & { variant?: ButtonVariant }

export const Button = ({ variant = 'gold', className, ...props }: ButtonProps) => (
  <button {...props} className={cx(BUTTON_VARIANTS[variant], className)} />
)

// A square button holding only an icon. Give it a title or aria-label.
export const IconButton = ({ className, ...props }: ComponentProps<'button'>) => (
  <button {...props} className={cx('btn-icon', className)} />
)
