import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown } from 'lucide-react'
import styles from './legal-document.module.css'

type DocumentLink = { title: string; href: string }

export type LegalSection = {
  id: string
  title: string
  body: ReactNode
}

export function LegalDocument({ document, summary, sections, related }: {
  document: DocumentLink & { effectiveDate: string }
  summary: string
  sections: readonly LegalSection[]
  related: DocumentLink
}) {
  const effectiveDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(document.effectiveDate))
  const contents = (
    <ul>
      {sections.map(({ id, title }) => (
        <li key={id}><a href={`#${id}`}>{title}</a></li>
      ))}
    </ul>
  )

  return (
    <>
      <header className="trail-page-header">
        <div className="site-shell max-w-6xl">
          <h1 className="trail-heading">{document.title}</h1>
          <p className="max-w-xl text-muted-foreground">{summary}</p>
          <p className="text-sm font-medium">Effective <time dateTime={document.effectiveDate}>{effectiveDate}</time></p>
        </div>
      </header>

      <div className={`site-shell max-w-6xl ${styles.layout}`}>
        <nav className={`${styles.contents} ${styles.desktopContents}`} aria-labelledby="legal-contents-heading" data-print-hide>
          <h2 id="legal-contents-heading">On this page</h2>
          {contents}
        </nav>
        <details className={`${styles.contents} ${styles.mobileContents}`} data-print-hide>
          <summary>On this page <ChevronDown aria-hidden="true" className="size-4" /></summary>
          <nav aria-label="On this page">{contents}</nav>
        </details>

        <article className={styles.document} aria-label={document.title}>
          {sections.map(({ id, title, body }) => (
            <section key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-heading`} className={styles.section}>
              <h2 id={`${id}-heading`}>{title}</h2>
              <div className={styles.prose}>{body}</div>
            </section>
          ))}
          <div className={styles.related} data-print-hide>
            <Link href={related.href} className="trail-text-link">
              <span className="underline underline-offset-4">{related.title}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </article>
      </div>
    </>
  )
}
