import { forwardRef } from 'react'
import './badge-colors.scss'
import './badge-group.scss'
import './badge.scss'

/** The same four steps as the button, so the two line up side by side. */
export type BadgeSize = 'small' | 'compact' | 'default' | 'large'

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'ghost' | 'white' | 'gray' | 'green' | 'yellow' | 'default'
  size?: BadgeSize
  appearance?: 'default' | 'subdued' | 'emphasized'
  trimText?: boolean
}

export const Badge = forwardRef<HTMLDivElement, BadgeProps>(
  ({ variant, size = 'default', appearance = 'default', trimText = false, className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`tiptap-badge ${className || ''}`}
        data-style={variant}
        data-size={size}
        data-appearance={appearance}
        data-text-trim={trimText ? 'on' : 'off'}
        {...props}
      >
        {children}
      </div>
    )
  }
)

Badge.displayName = 'Badge'

export default Badge
