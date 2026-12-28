'use client'

import { useEffect, useRef, useState } from 'react'
import { useInView } from 'motion/react'
import { usePrefersReducedMotion, useSitePreference } from '@/lib/site-preferences'

const SPOT_WORDS = [
  'quiet',
  'hidden',
  'calm',
  'peaceful',
  'secluded',
  'chill',
  'low-key',
  'underrated',
  'cozy',
  'untouched',
  'aesthetic',
  'offbeat',
  'secret',
  'breezy',
  'safe',
]
const WORD_INTERVAL = 2000

export function ContributeHeading() {
  const ref = useRef<HTMLHeadingElement>(null)
  const inView = useInView(ref)
  const reducedMotion = usePrefersReducedMotion()
  const [headline] = useSitePreference('headline')
  const shouldRotate = !reducedMotion && headline === 'on'
  const isRotating = shouldRotate && inView
  const [wordIndex, setWordIndex] = useState(0)
  const word = SPOT_WORDS[shouldRotate ? wordIndex : 0]
  const article = /^[aeiou]/.test(word) ? 'an' : 'a'

  useEffect(() => {
    if (!isRotating) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setWordIndex((index) => (index + 1) % SPOT_WORDS.length)
    }, WORD_INTERVAL)
    return () => window.clearInterval(timer)
  }, [isRotating])

  return (
    <h2 ref={ref} className="trail-heading">
      Know <span className="sr-only">a quiet</span>
      <span className="home-contribute-phrase" aria-hidden="true">
        {article}{' '}
        <span className="home-contribute-word" data-rotating={isRotating}>
          <span key={word} className="home-contribute-word-text">{word}</span>
        </span>
      </span>{' '}spot near you?
    </h2>
  )
}
