import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { ArrowUpRight, Compass, Mail, MapPinPlus, Settings2, ShieldCheck } from 'lucide-react'
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from '@/components/ui/accordion'
import { contact } from '@/lib/constants/contact'

// Add a canonical and social preview without changing the FAQ.
export const metadata = pageMetadata(
  'Frequently Asked Questions',
  'Learn how to explore Nepal, save places, add photos and videos, and track a submission on HiddenGems Nepal.',
  '/faq',
)

const topics = [
  {
    id: 'explore', title: 'Explore and save', icon: Compass,
    questions: [
      {
        title: 'How do I find places in a district?',
        answer: <>Open <Link href="/explore">Explore</Link> and choose a district. Narrow your search by category or switch to the <Link href="/explore?view=map#explore-results">interactive map</Link> to see where places are.</>,
      },
      {
        title: 'How do I find places near me?',
        answer: <>Open the <Link href="/explore?view=map#explore-results">interactive map</Link>, choose Near Me, and allow location access when your browser asks. You can also browse by district if you prefer to keep location access off.</>,
      },
      {
        title: 'What is the Hidden Score?',
        answer: <>It’s a 0–100 estimate of how under-the-radar a place is. A higher score means it’s considered less widely known. Use <Link href="/explore?sort=most_hidden">Most Hidden</Link> to find these spots, or <Link href="/explore?sort=highest_rated">Highest Rated</Link> to browse by traveler ratings.</>,
      },
      {
        title: 'How do I save or review a place?',
        answer: <><Link href="/login">Sign in</Link> and open a verified place. Use Save to add it to <Link href="/profile?tab=saved">Saved Gems</Link>, or leave a rating or comment if you’ve visited.</>,
      },
    ],
  },
  {
    id: 'share', title: 'Share a place', icon: MapPinPlus,
    questions: [
      {
        title: 'What do I need to submit a place?',
        answer: <>Open <Link href="/submit">Share a Place</Link> and add the name, category, district, a description, what makes it special, and at least one photo. Drop a map pin if you know the exact spot. Tips about getting there, costs, and the best time to visit are welcome.</>,
      },
      {
        title: 'How do I add photos and pick a cover?',
        answer: <>Choose JPG, PNG, or WebP files, drag them onto the upload area, or press <kbd>Ctrl+V</kbd> (<kbd>⌘V</kbd> on Mac) to paste a copied image. You can also add a public image link. Add up to 12 photos and use the star on a preview to pick the cover.</>,
      },
      {
        title: 'Can I upload and preview a video?',
        answer: <>Under Videos and links, choose Upload video. MP4, WebM, and MOV are accepted. The preview shows a frame from the clip and has playback controls. Each video can be up to 3.5 MB, and the combined upload limit for photos and video is 3.8 MB. For larger clips, share a link.</>,
      },
      {
        title: 'Can I share a video link or social post?',
        answer: <>Paste a public YouTube, Instagram, TikTok, Facebook, X, or Vimeo link and choose Add link. After submitting, open Videos and posts on the confirmation screen. Choose Play here when the provider supports it, or open the original post.</>,
      },
    ],
  },
  {
    id: 'verification', title: 'Verification and edits', icon: ShieldCheck,
    questions: [
      {
        title: 'When will other people be able to see my place?',
        answer: <>New places appear on the homepage and in <Link href="/explore?status=pending">Explore</Link> with a Pending verification label. People can see the place details and photos as it’s reviewed. You can play your uploaded video from the confirmation screen. Other visitors can play it and leave ratings once the place is verified.</>,
      },
      {
        title: 'Where can I check or edit my submission?',
        answer: <>Open <Link href="/profile">My places</Link> to check its status or choose Edit. You can update the map pin, photos, videos, and other details. If the place was verified, saving changes sends it back for review.</>,
      },
      {
        title: 'What if directions or details are out of date?',
        answer: <>Use <a href="#faq-contact">Contact us</a> with a link to the place and what needs updating. If you shared the place yourself, you can edit it from <Link href="/profile">My places</Link>.</>,
      },
    ],
  },
  {
    id: 'settings', title: 'Account and settings', icon: Settings2,
    questions: [
      {
        title: 'Do I need an account to browse?',
        answer: <>You can browse the homepage, Explore, and the map without an account. <Link href="/login">Sign in</Link> to save places, contribute, or leave a review.</>,
      },
      {
        title: 'How do I reset my password?',
        answer: <>Go to <Link href="/forgot-password">Forgot password</Link> and enter the email address you signed up with. Follow the reset steps from your email.</>,
      },
      {
        title: 'Can I stop the homepage photos from moving?',
        answer: <>Open <Link href="/settings#site-discovery">Settings</Link> and turn off Autoplay homepage photos. You can still browse Around Nepal with its arrows, by dragging with a mouse, or by swiping on a phone.</>,
      },
    ],
  },
]

export default function FAQPage() {
  return (
    <>
      <header className="trail-page-header">
        <div className="site-shell max-w-6xl">
          <h1 className="trail-heading">Frequently asked questions</h1>
          <p className="max-w-xl text-muted-foreground">Find places, share a discovery, or check what happens after you submit.</p>
        </div>
      </header>

      <div className="site-shell grid max-w-6xl items-start gap-9 py-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 lg:py-12">
        <nav aria-label="FAQ topics" className="lg:sticky lg:top-24">
          <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-1">
            {topics.map(({ id, title, icon: Icon }) => (
              <li key={id} className="min-w-0">
                <a href={`#faq-${id}`} className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-foreground hover:bg-muted/70 hover:text-primary-ink sm:px-3">
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-primary-ink" /><span className="underline decoration-current underline-offset-4">{title}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-10 sm:space-y-12">
          {topics.map(({ id, title, questions }) => (
            <section key={id} id={`faq-${id}`} tabIndex={-1} className="space-y-3 scroll-mt-7" aria-labelledby={`faq-${id}-heading`}>
              <h2 id={`faq-${id}-heading`} className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
              <Accordion className="faq-accordion" multiple>
                {questions.map(({ title, answer }) => (
                  <AccordionItem key={title} value={title} className="border-b last:border-b-0">
                    <AccordionTrigger>{title}</AccordionTrigger>
                    <AccordionPanel><p className="[&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4">{answer}</p></AccordionPanel>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          ))}

          <section id="faq-contact" tabIndex={-1} aria-labelledby="faq-contact-heading" className="flex scroll-mt-7 flex-wrap items-center justify-between gap-3 border-t pt-5">
            <div>
              <h2 id="faq-contact-heading" className="text-lg font-semibold tracking-tight">Still need help?</h2>
              <p className="mt-1 text-sm text-muted-foreground">If it’s about a place, include a link to the listing.</p>
            </div>
            <a href={contact.mailto} className="trail-text-link">
              <Mail aria-hidden="true" className="size-4" /> <span className="underline underline-offset-4">Contact us</span> <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          </section>
        </div>
      </div>
    </>
  )
}
