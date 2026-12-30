import Link from 'next/link'
import { LegalDocument, type LegalSection } from '@/components/layout/legal-document'
import { contact } from '@/lib/constants/contact'
import { legal } from '@/lib/constants/legal'
import { pageMetadata } from '@/lib/seo'

const summary = 'The rules for using HiddenGems Nepal, sharing places, and contributing to the travel guide.'

export const metadata = pageMetadata(legal.terms.title, summary, legal.terms.href)

const sections: LegalSection[] = [
  {
    id: 'acceptance-and-eligibility',
    title: 'Acceptance and eligibility',
    body: <>
      <p>These Terms govern your use of HiddenGems Nepal, a community travel guide operated by {legal.operator}. By using the service after these Terms are made available to you, you agree to them. If you decline, stop using the service.</p>
      <p>You can browse public listings without an account. To create an account, you must be at least {legal.minimumAccountAge} years old and legally able to agree to these Terms.</p>
    </>,
  },
  {
    id: 'your-account',
    title: 'Your account',
    body: <>
      <p>Provide accurate account information and keep your email address current. Protect your password, sign-in codes, Google account, and devices. Use only accounts you are authorized to access and <a href={contact.mailto}>contact us</a> promptly if you suspect unauthorized use.</p>
      <p>You need to sign in to save places, submit listings, or leave ratings and comments. Our <Link href={legal.privacy.href}>Privacy Policy</Link> explains how we handle your information and contributions.</p>
    </>,
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    body: <>
      <p>Use the site lawfully and respect other contributors and the places they share. You must not do any of the following.</p>
      <ul>
        <li>Post knowingly misleading listings, directions, or access or safety information. Manipulating ratings, comments, or heart counts is prohibited.</li>
        <li>Impersonate another person or business, harass contributors, or post spam, scams, or deceptive links.</li>
        <li>Publish another person’s private address, contact details, precise location, or identifiable images without a lawful basis and any required permission. Respect access restrictions and avoid publishing locations where disclosure would put people or protected sites at risk.</li>
        <li>Upload or link to material that infringes someone else’s rights, contains malicious code, or violates applicable law.</li>
        <li>Bypass account, media, or moderation controls, scrape personal contact details, or use automation that interferes with the site or evades usage limits.</li>
      </ul>
    </>,
  },
  {
    id: 'ownership-and-contributions',
    title: 'Ownership and contributions',
    body: <>
      <h3>Platform material</h3>
      <p>{legal.operator} and the site’s licensors retain their rights in the site’s branding, design, software, and original editorial content. You may use the site and its ordinary sharing features under these Terms. Third-party maps, imagery, software, and media remain subject to their owners’ rights and applicable licenses.</p>
      <h3>Your contributions</h3>
      <p>You retain the rights you hold in your submissions, photos, videos, ratings, comments, and profile content. By contributing, you give us a non-exclusive, worldwide, royalty-free license to host, store, reproduce, resize, format, and display your content as needed to operate, moderate, and share the guide. This includes listing previews and contributor pages. We may use service providers for those purposes. Submit or link to content only if you have the necessary rights and permissions.</p>
      <p>New submissions can appear publicly during review. We may correct, restrict, decline, or remove contributions. A listing can remain after account closure with its account attribution cleared. We may continue to use retained content for the purposes above, subject to applicable law and the <Link href={legal.privacy.href}>Privacy Policy</Link>. To report a rights violation or request removal, <a href={contact.mailto}>send us the page link and details</a>.</p>
    </>,
  },
  {
    id: 'third-party-services',
    title: 'Third-party links and services',
    body: <p>The guide uses external maps and media players and links to Google Maps, social platforms, and sites submitted by users. Those services have their own terms and privacy practices. Any arrangements you make with a place operator or other third party are between you and that party.</p>,
  },
  {
    id: 'warranties-and-liability',
    title: 'Travel information and liability',
    body: <>
      <p>Listings, maps, routes, prices, and access details can change. A <strong>Verified</strong> label means a listing has passed our review. Check current conditions, opening hours, permissions, route suitability, weather, and safety before visiting. Follow local rules and make travel decisions based on your own circumstances.</p>
      <p>To the extent permitted by law, HiddenGems Nepal is provided <strong>as is</strong> and <strong>as available</strong>. We disclaim implied warranties of merchantability, fitness for a particular purpose, and non-infringement. We make no guarantee of uninterrupted access or the accuracy, completeness, or currency of listings, maps, or third-party content.</p>
      <p>To the extent permitted by law, liability for indirect, incidental, special, or consequential losses arising from use of the service is excluded. Mandatory consumer rights and any liability that applicable law makes non-excludable continue to apply in full.</p>
    </>,
  },
  {
    id: 'suspension-and-closure',
    title: 'Suspension and account closure',
    body: <>
      <p>We may restrict or suspend access, moderate content, or terminate an account for a material breach of these Terms, a security or safety risk, or a legal requirement. Where reasonable and lawful, we will explain the action and provide a way to contact us for review. We may act immediately to protect people or the service.</p>
      <p>To close your account, choose <strong>Request account closure</strong> in <Link href="/profile?tab=settings">Profile settings</Link>. We review the request, and you can cancel it while it is pending. The <Link href={legal.privacy.href}>Privacy Policy</Link> explains what closure means for your information and contributions. The provisions for retained contributions, liability, and disputes continue to apply as relevant after closure.</p>
    </>,
  },
  {
    id: 'governing-law',
    title: 'Governing law and disputes',
    body: <p>The laws of Nepal govern these Terms. You may <a href={contact.mailto}>contact us</a> to seek an informal resolution. Disputes may be brought before the competent courts of Nepal, subject to any mandatory right to bring a claim elsewhere or use an available consumer dispute-resolution process. Mandatory protections under applicable consumer law continue to apply.</p>,
  },
  {
    id: 'changes-and-contact',
    title: 'Changes and contact',
    body: <>
      <p>We will post updated Terms with a new effective date. We will give reasonable advance notice of material changes where practicable and obtain your agreement where required. Changes apply from the stated effective date, subject to applicable law.</p>
      <p>For questions or legal notices, contact {legal.operator} at <a href={contact.mailto}>{contact.email}</a>.</p>
    </>,
  },
]

export default function TermsPage() {
  return <LegalDocument document={legal.terms} summary={summary} sections={sections} related={legal.privacy} />
}
