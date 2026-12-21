'use client'

import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import type { PointerEvent, ReactNode } from 'react'

// Adapted from Fancy UI's CardContainer by RamaHerbin (MIT).
const POINTER_MOTION = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const SPRING = { type: 'spring', duration: 0.5, bounce: 0.2 } as const

export function PerspectiveCard({ children }: { children: ReactNode }) {
  const horizontal = useMotionValue(0)
  const vertical = useMotionValue(0)
  const rotateY = useSpring(horizontal, SPRING)
  const rotateX = useSpring(vertical, SPRING)
  const transform = useTransform(() => `rotateX(${rotateX.get()}deg) rotateY(${rotateY.get()}deg)`)

  function resetTilt() {
    horizontal.set(0)
    vertical.set(0)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || !window.matchMedia(POINTER_MOTION).matches) return

    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    horizontal.set(((event.clientX - left) / width - 0.5) * 12)
    vertical.set((0.5 - (event.clientY - top) / height) * 10)
  }

  return (
    <div className="home-photo-perspective" onPointerMove={move} onPointerLeave={resetTilt} onPointerCancel={resetTilt}>
      <motion.div className="home-photo-plane" style={{ transform }}>{children}</motion.div>
    </div>
  )
}
