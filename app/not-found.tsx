import type { Metadata } from 'next'
import { NotFoundContent } from '@/components/layout/not-found-content'

export const metadata: Metadata = {
  title: 'Page not found',
  description: 'Find your way back to HiddenGems Nepal or browse local places across Nepal.',
}

export default function NotFound() {
  return <NotFoundContent title="Page not found" message="This page may have moved or the link may have changed." />
}
