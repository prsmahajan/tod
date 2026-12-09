import React, { type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type SpinnerProps = ComponentProps<'svg'> & { label?: string }

function Spinner({ className, label = 'Loading', ...props }: SpinnerProps) {
  return (
    <svg
      role="status"
      aria-label={label}
      viewBox="0 0 24 24"
      fill="none"
      className={cn('inline-block size-4 shrink-0 align-middle animate-[spin_1s_steps(12)_infinite] motion-reduce:animate-none', className)}
      {...props}
    >
      {Array.from({ length: 12 }, (_, segment) => (
        <path
          key={segment}
          d="M12 2.5v4"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          opacity={(segment + 1) / 12}
          transform={`rotate(${segment * 30} 12 12)`}
        />
      ))}
    </svg>
  )
}

export { Spinner }
