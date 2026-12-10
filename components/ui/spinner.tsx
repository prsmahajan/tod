'use client'

import React, { useEffect, useRef, type ComponentProps } from 'react'
import { gsap } from 'gsap'
import { cn } from '@/lib/utils'

type SpinnerProps = ComponentProps<'span'> & { label?: string }

const logoMask = "url('/images/loader-logo.png') center / contain no-repeat"

function Spinner({ className, label = 'Loading', ...props }: SpinnerProps) {
  const logo = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const mark = logo.current
    if (!mark) return

    const motion = gsap.matchMedia()
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.timeline({ repeat: -1 })
        .to(mark, { rotation: 360 * 3, duration: 2.4, ease: 'none' })
        .to(mark, { opacity: 0.22, duration: 0.24, ease: 'power1.out' })
        .set(mark, { rotation: 0 })
        .to(mark, { opacity: 1, duration: 0.2, ease: 'power1.inOut' })
    })

    return () => motion.revert()
  }, [])

  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-block size-4 shrink-0 align-middle', className)}
      {...props}
    >
      <span
        ref={logo}
        aria-hidden="true"
        className="block size-full bg-current"
        style={{ mask: logoMask, WebkitMask: logoMask }}
      />
    </span>
  )
}

export { Spinner }
