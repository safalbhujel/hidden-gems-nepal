'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView } from 'motion/react'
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
const WORD_INTERVAL = 900

export function ContributeHeading() {
  const ref = useRef<HTMLHeadingElement>(null)
  const inView = useInView(ref, { amount: 0.5 })
  const reducedMotion = usePrefersReducedMotion()
  const [headline] = useSitePreference('headline')
  const shouldRotate = !reducedMotion && headline === 'on'
  const [wordIndex, setWordIndex] = useState(0)
  const word = SPOT_WORDS[shouldRotate ? wordIndex : 0]
  const article = /^[aeiou]/.test(word) ? 'an' : 'a'

  useEffect(() => {
    if (!inView || !shouldRotate) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setWordIndex((index) => (index + 1) % SPOT_WORDS.length)
    }, WORD_INTERVAL)
    return () => window.clearInterval(timer)
  }, [inView, shouldRotate])

  return (
    <h2 ref={ref} className="trail-heading">
      Know <span className="sr-only">a quiet</span>
      <span aria-hidden="true">{article}</span>{' '}
      <span className="home-contribute-word" aria-hidden="true">
        {!shouldRotate ? (
          <span>{word}</span>
        ) : (
          <>
            <span className="home-contribute-word-size">{word}</span>
            <AnimatePresence initial={false}>
              <motion.span
                key={word}
                className="home-contribute-word-text"
                initial={{ opacity: 0, transform: 'translateY(100%)' }}
                animate={{ opacity: 1, transform: 'translateY(0%)' }}
                exit={{ opacity: 0, transform: 'translateY(-100%)' }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              >
                {word}
              </motion.span>
            </AnimatePresence>
          </>
        )}
      </span>{' '}spot near you?
    </h2>
  )
}
