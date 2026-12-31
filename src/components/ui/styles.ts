// The class names behind the shared controls. The looks themselves live in index.css, so a link
// that should look like a button can use the same class (btn-gold, btn-gold-outline, …).

export const BUTTON_VARIANTS = {
  gold: 'btn-gold',
  outline: 'btn-gold-outline',
  inactive: 'btn-gold-inactive',
  red: 'btn-red',
  amber: 'btn-amber',
  subtle: 'btn-admin',
  secondary: 'btn-secondary',
  small: 'btn-small',
} as const

export type ButtonVariant = keyof typeof BUTTON_VARIANTS

// md: public forms. sm: admin forms. xs: dense rows. bare: no styling, for one-off fields.
export type FieldSize = 'md' | 'sm' | 'xs'
export type FieldVariant = 'field' | 'bare'

// Written out in full: Tailwind only keeps the classes it can find as whole words
export const FIELD_SIZES: Record<FieldSize, string> = {
  md: 'field-md',
  sm: 'field-sm',
  xs: 'field-xs',
}

export const AREA_SIZES = { md: 'field-area-md', sm: 'field-area-sm' } as const

export const cx = (...classes: (string | false | null | undefined)[]) =>
  classes.filter(Boolean).join(' ')
