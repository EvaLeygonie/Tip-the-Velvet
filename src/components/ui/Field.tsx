import type { ComponentProps } from 'react'
import { AREA_SIZES, cx, FIELD_SIZES, type FieldSize, type FieldVariant } from './styles'

type Shared = { variant?: FieldVariant }

type TextInputProps = Omit<ComponentProps<'input'>, 'size'> & Shared & { size?: FieldSize }

export const TextInput = ({
  variant = 'field',
  size = 'md',
  className,
  ...props
}: TextInputProps) => (
  <input
    {...props}
    className={cx(variant === 'field' && `field ${FIELD_SIZES[size]}`, className) || undefined}
  />
)

type TextAreaProps = ComponentProps<'textarea'> & Shared & { size?: 'md' | 'sm' }

// A text area takes its height from rows or a class, so a size only sets the text
export const TextArea = ({
  variant = 'field',
  size = 'md',
  className,
  ...props
}: TextAreaProps) => (
  <textarea
    {...props}
    className={cx(variant === 'field' && `field ${AREA_SIZES[size]}`, className) || undefined}
  />
)

type SelectFieldProps = Omit<ComponentProps<'select'>, 'size'> &
  Shared & {
    size?: FieldSize
    // Gold capitals, for a select that shows a status
    status?: boolean
  }

export const SelectField = ({
  variant = 'field',
  size = 'md',
  status,
  className,
  ...props
}: SelectFieldProps) => (
  <select
    {...props}
    className={
      cx(
        variant === 'field' && `field field-select ${FIELD_SIZES[size]}`,
        status && 'field-status',
        className
      ) || undefined
    }
  />
)
