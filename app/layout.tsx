import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ActionFeedbackProvider } from "@/components/layout/action-feedback";
import { CookiePreferences } from "@/components/layout/cookie-preferences";
import { SiteUtilities } from "@/components/layout/site-utilities";
import { getServerUserProfile } from "@/lib/supabase/server";
import { headers } from "next/headers";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  metadataBase: new URL("https://hidden-gems-nepal.vercel.app"),
  title: {
    default: "HiddenGems Nepal",
    template: "%s | HiddenGems Nepal",
  },
  description:
    "Discover quiet trails, hilltop viewpoints, mountain lakes, and local food across Nepal. Browse community-submitted places or find a spot on the map.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialUserProfile = await getServerUserProfile().catch(() => null);
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const copyrightYear = new Intl.DateTimeFormat("en", {
    year: "numeric",
    timeZone: "Asia/Kathmandu",
  }).format(new Date());

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans", geist.variable)}
    >
      <body className="antialiased">
        <ThemeProvider
          nonce={nonce}
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <ActionFeedbackProvider>
            <div className="flex min-h-dvh flex-col bg-background">
              <a className="site-skip-link" href="#main-content">Skip to content</a>
              <Navbar initialUserProfile={initialUserProfile} />
              <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">{children}</main>
              <Footer copyrightYear={copyrightYear} />
              <SiteUtilities />
              <CookiePreferences sendAnalytics={Boolean(process.env.GA_MEASUREMENT_ID && process.env.GA_API_SECRET)} />
            </div>
          </ActionFeedbackProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
