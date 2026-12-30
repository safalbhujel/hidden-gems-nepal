import Link from 'next/link'
import { LegalDocument, type LegalSection } from '@/components/layout/legal-document'
import { contact } from '@/lib/constants/contact'
import { legal } from '@/lib/constants/legal'
import { pageMetadata } from '@/lib/seo'

const summary = 'How HiddenGems Nepal handles your information, what other people can see, and the choices you have.'

export const metadata = pageMetadata(legal.privacy.title, summary, legal.privacy.href)

const sections: LegalSection[] = [
  {
    id: 'who-we-are',
    title: 'Who we are',
    body: <p>HiddenGems Nepal is a community travel guide operated by {legal.operator}, who is responsible for the personal information described in this policy. This policy applies when you browse the guide, use its maps, create an account, contribute content, or contact us.</p>,
  },
  {
    id: 'information-we-collect',
    title: 'Information we collect',
    body: <>
      <h3>Information you provide</h3>
      <ul>
        <li><strong>Account and profile.</strong> We collect your name and email address when you register by email. Your profile can also include a username, avatar, banner choice, bio, Instagram handle, Facebook profile link, or WhatsApp number or link.</li>
        <li><strong>Place submissions.</strong> We collect the listing details you provide, including names, descriptions, districts, categories, addresses or landmarks, map pins, travel tips, cost estimates, photos, videos, and links to outside media. Other members’ contributions may contain information about you, such as an image in a place photo.</li>
        <li><strong>Activity and correspondence.</strong> We record the places you save, heart reactions, ratings, and comments. When you contact us or request account closure, we receive the information you provide and keep a record of the request.</li>
      </ul>
      <h3>Information from your browser</h3>
      <ul>
        <li><strong>Requests and security.</strong> Web requests provide information such as your IP address, requested resource, and browser details. We use coded versions of IP addresses, email addresses, or account IDs in rate-limit records to prevent abuse.</li>
        <li><strong>Device location.</strong> If you choose <strong>Near Me</strong> and grant browser permission, Explore uses your coordinates in the browser to center the map and show your position. Map tile requests reflect the area displayed. In the submission form, <strong>My Location</strong> sets a proposed place pin. The picker can send the pin coordinates to Mapbox to look up an address. We save the pin and address with the listing if you submit them.</li>
        <li><strong>Campaign information.</strong> If you allow analytics and campaign measurement is enabled, we send the labels from tagged links and a new random identifier for each event to Google Analytics. These events are separate from your HiddenGems Nepal account.</li>
      </ul>
      <h3>Authentication and Google sign-in</h3>
      <p>Supabase Auth processes account identifiers, email addresses, passwords when used, one-time codes, and session information. It handles transactional emails for sign-in, verification, recovery, and account changes. If you choose Google sign-in, we receive your Google account identifier, email address, and available profile details for sign-in. Your Google profile photo may be used as your default avatar.</p>
    </>,
  },
  {
    id: 'how-we-use-information',
    title: 'How we use your information',
    body: <>
      <ul>
        <li><strong>Run accounts and contributions.</strong> We authenticate you, manage your profile and saved places, publish listings, display ratings and comments, and credit contributors. Where the GDPR applies, we rely on performance of our agreement for the processing necessary to deliver features you request.</li>
        <li><strong>Maintain and protect the service.</strong> We review submissions, moderate contributions, prevent abuse, investigate incidents, and respond to support and privacy requests. Where the GDPR applies, we rely on our legitimate interests in running a reliable guide, securing the service, and resolving disputes. We process information to meet legal obligations where required.</li>
        <li><strong>Provide optional features.</strong> Where the GDPR applies, we rely on your consent for optional device-location access and campaign measurement. You can manage location access in your browser and campaign analytics in <strong>Cookie settings</strong>.</li>
      </ul>
      <h3>What other people can see</h3>
      <ul>
        <li><strong>Explorer profiles.</strong> Visitors can see your display name, any username you set, avatar, banner, and public contribution activity. Your bio appears when you turn on public visibility. Signed-in members can see the social contacts you add, including a WhatsApp link that can reveal your number. Uploaded avatars have publicly accessible URLs.</li>
        <li><strong>Places and contributions.</strong> New listings are shared during review by default. Visitors can see listing details, pins, photos, and supported social posts while a place is pending. Access to uploaded place videos is restricted until approval. Ratings and comments on approved places can appear with your contributor identity. Your saved places are available through your account, and heart counts are displayed in aggregate.</li>
        <li><strong>Public copies.</strong> Other people can copy or share material they can see. Search engines may index public pages. Use care when providing personal details, identifiable images, or precise locations.</li>
      </ul>
    </>,
  },
  {
    id: 'third-party-services',
    title: 'Third-party services and transfers',
    body: <>
      <ul>
        <li><strong>Vercel</strong> hosts the website and handles web requests and operational logs.</li>
        <li><strong>Supabase Auth, Postgres/PostGIS, and Storage</strong> handle authentication, account email workflows, database and location records, and uploaded media.</li>
        <li><strong>Google OAuth</strong> handles Google sign-in when you choose it. <strong>Google Analytics 4 Measurement Protocol</strong> receives server-sent campaign events when measurement is enabled and you allow analytics.</li>
        <li><strong>Mapbox GL JS and Geocoding API</strong> provide maps, terrain, and location lookups. Mapbox can receive your IP address, map requests, map-use events, location search text, and coordinates sent for address lookup. <strong>OpenStreetMap</strong> and <strong>NASA Earthdata GIBS</strong> receive requests for fallback street map tiles and satellite imagery, respectively.</li>
        <li><strong>YouTube, Instagram, TikTok, Facebook, X, and Vimeo</strong> provide third-party players that load when you choose <strong>Play here</strong>. We may contact Instagram, TikTok, or Facebook to resolve a short link.</li>
        <li><strong>External media and links.</strong> Your browser may fetch Google-hosted avatars or linked photos and videos when displayed. The site can also fetch supported images from hosts such as Unsplash. Google Maps directions, WhatsApp and X sharing, and social profile links open those services when you select them.</li>
      </ul>
      <p>A third party that your browser contacts can receive your IP address and browser information. Its player or website may use cookies and recognize you if you are signed in there. Its privacy policy governs its own handling of that information. We may also disclose information to authorities where the law requires it, or where the law permits disclosure necessary to address abuse or protect rights or safety.</p>
      <h3>International processing</h3>
      <p>We operate the guide from Nepal. Our providers may process data in the United States and other countries, depending on their hosting, delivery, and support arrangements. Where the GDPR requires a transfer safeguard, applicable safeguards can include standard contractual clauses in provider agreements. Contact us to ask which safeguards apply to your information and how to obtain a copy.</p>
    </>,
  },
  {
    id: 'cookies-and-storage',
    title: 'Cookies and browser storage',
    body: <ul>
      <li><strong>Sign-in.</strong> Supabase cookies support sign-in and keep your session available across visits. They may be refreshed as you use the site.</li>
      <li><strong>Cookie choices.</strong> The site remembers your analytics choice for 180 days in the <code>hgn_consent</code> cookie. Open <strong>Cookie settings</strong> in the footer and choose <strong>Necessary only</strong> to stop future campaign measurement.</li>
      <li><strong>Display preferences.</strong> Browser local storage remembers your theme, homepage photo playback, and headline rotation settings until you change or clear them.</li>
      <li><strong>Campaign measurement.</strong> If you allow analytics, we use tab session storage to avoid counting the same tagged visit repeatedly in that tab. Choosing <strong>Necessary only</strong> clears that entry in the current tab.</li>
      <li><strong>Maps and external media.</strong> Mapbox GL JS can store a map-use identifier and related information locally. Mapbox storage and third-party players operate separately from campaign consent. You can clear site storage in your browser and choose whether to load a third-party player.</li>
    </ul>,
  },
  {
    id: 'security-and-retention',
    title: 'Security and retention',
    body: <>
      <p>We use HTTPS, account and media access controls, rate limits, and multi-factor authentication for the staff console.</p>
      <ul>
        <li><strong>Accounts and support.</strong> We keep account and profile data while your account is active and during closure review. We keep support records while needed to resolve and follow up on a request.</li>
        <li><strong>Listings and media.</strong> Material can stay in the guide while it remains useful as a listing or contribution. We review removed content and unused media for deletion based on whether they are still referenced, needed for moderation, or subject to legal obligations.</li>
        <li><strong>Security, audit records, and backups.</strong> Retention depends on the purpose and configured backup and logging periods. We keep records as needed for service recovery, security incidents, moderation, legal obligations, or disputes. Inactive rate-limit records become eligible for cleanup after 24 hours.</li>
        <li><strong>Campaign data.</strong> Where enabled, event-level retention follows the Google Analytics property settings. We use campaign reports to understand visits from shared links.</li>
      </ul>
      <p>Request account closure in <Link href="/profile?tab=settings">Profile settings</Link> and cancel it there while it is pending. We review and verify the request before closing the account. Account deletion removes associated records such as your profile, saved places, ratings, and hearts. Submitted places can remain with your account attribution cleared. Identifying details in a listing, older comments, or media may require separate removal. Include links to that material when you contact us.</p>
    </>,
  },
  {
    id: 'privacy-rights',
    title: 'Your privacy rights and choices',
    body: <>
      <p>Email us to request access to or a copy of your information, correction, or deletion. We may verify your identity and will respond within the time required by applicable law. You can also change profile details and bio visibility in <Link href="/profile?tab=settings">Profile settings</Link>.</p>
      <p>Depending on applicable law, you may also be entitled to receive portable data, restrict processing, object to processing based on legitimate interests, withdraw consent going forward, or complain to your data protection authority. Use <strong>Cookie settings</strong> to withdraw campaign analytics consent and your browser settings to revoke location permission.</p>
      <p>Where California privacy law applies, you may have rights to know, access, correct, or delete personal information, opt out of sale or sharing for cross-context behavioral advertising, limit certain uses of sensitive personal information, and exercise these rights without discrimination. You or your authorized agent can use the contact email below to make a request.</p>
    </>,
  },
  {
    id: 'childrens-privacy',
    title: 'Children’s privacy',
    body: <p>HiddenGems Nepal is a general-audience travel guide. You must be {legal.minimumAccountAge} or older to create an account. If you are a parent or guardian and believe a child has created an account or shared personal information in circumstances requiring your permission, contact us so we can review it and take any steps required by law.</p>,
  },
  {
    id: 'changes-and-contact',
    title: 'Changes and contact',
    body: <>
      <p>We will post updates on this page and change the effective date. We will give additional notice or obtain consent for material changes where required by law.</p>
      <p>For privacy questions or requests, contact {legal.operator} at <a href={contact.mailto}>{contact.email}</a>.</p>
    </>,
  },
]

export default function PrivacyPage() {
  return <LegalDocument document={legal.privacy} summary={summary} sections={sections} related={legal.terms} />
}
