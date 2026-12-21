import Link from 'next/link'
import { ArrowUpRight, Mail } from 'lucide-react'
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from '@/components/ui/accordion'
import { contact } from '@/lib/constants/contact'

export const metadata = {
  title: 'Frequently Asked Questions',
  description: 'Find out how to explore the map, save places, and share a destination on HiddenGems Nepal.',
}

const questions = [
  { title: 'How do I find places in a district?', answer: <>Open <Link href="/explore">Explore</Link> and choose a district. Use the category filters or <Link href="/explore?view=map#explore-results">switch to the map</Link> to see where places are.</> },
  { title: 'Can I save places for a trip?', answer: <>Yes. <Link href="/login">Log in</Link>, open a place, and select Save. Your saved places appear on <Link href="/profile">your profile</Link>.</> },
  { title: 'How do I share a place?', answer: <>Use <Link href="/submit">Share a Place</Link> to add its name, district, photos, and any practical details. Drop a map pin if you know the exact location.</> },
  { title: 'When will my submission appear?', answer: <>A preview appears in <Link href="/explore?status=pending">Verification pending</Link>. Once verified, your place will have a full listing with photos, directions, and ratings. Follow your submission in <Link href="/profile">your profile</Link>.</> },
  { title: 'What if the directions or details are out of date?', answer: <>Email <a href={contact.mailto}>{contact.email}</a> with a link to the page and the details that need updating.</> },
]

export default function FAQPage() {
  return (
    <section className="site-shell py-10 md:py-20" aria-labelledby="faq-heading">
      <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] md:gap-14">
        <div>
          <h1 id="faq-heading" className="trail-heading">Frequently asked questions</h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground sm:text-base">Find places, plan a visit, and share what you discover.</p>
          <a href={contact.mailto} className="trail-text-link mt-3">
            <Mail aria-hidden="true" className="size-4" /> Contact us <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        </div>
        <Accordion className="faq-accordion">
          {questions.map(({ title, answer }) => (
            <AccordionItem key={title} value={title} className="border-b last:border-b-0">
              <AccordionTrigger>{title}</AccordionTrigger>
              <AccordionPanel><p>{answer}</p></AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}
