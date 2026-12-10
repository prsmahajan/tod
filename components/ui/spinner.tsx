'use client'

import React, { useEffect, useRef, type ComponentProps } from 'react'
import { gsap } from 'gsap'
import { cn } from '@/lib/utils'

type SpinnerProps = ComponentProps<'span'> & { label?: string }

const logoMask = "url('/images/loader-logo.png') center / contain no-repeat"
const logoTrail = `conic-gradient(
  from var(--loader-trail, 0deg),
  currentColor 0deg,
  color-mix(in srgb, currentColor 70%, transparent) 90deg,
  color-mix(in srgb, currentColor 42%, transparent) 180deg,
  color-mix(in srgb, currentColor 20%, transparent) 270deg,
  color-mix(in srgb, currentColor 12%, transparent) 360deg
)`

function Spinner({ className, label = 'Loading', ...props }: SpinnerProps) {
  const logo = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const mark = logo.current
    if (!mark) return

    const motion = gsap.matchMedia()
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.set(mark, { backgroundColor: 'transparent', backgroundImage: logoTrail, transformOrigin: '50% 50%' })
      gsap.fromTo(mark, { rotation: 0, '--loader-trail': '0deg' }, {
        rotation: 360 * 3,
        '--loader-trail': '-360deg',
        duration: 2.4,
        ease: 'none',
        repeat: -1,
      })
    })

    return () => motion.revert()
  }, [])

  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-grid size-4 shrink-0 place-items-center align-middle', className)}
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
