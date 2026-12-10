import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getServerUserProfile } from "@/lib/supabase/server";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  title: "HiddenGems Nepal",
  description:
    "Find quiet waterfalls, small tea shops, hilltop viewpoints, and peaceful spots and much more natural hidden gems across all 77 districts of Nepal. Shared by locals.",
  icons: {
    icon: "/icons/HiddenGemsNepal_Affinity.svg",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialUserProfile = await getServerUserProfile().catch(() => null);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans", geist.variable)}
    >
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <div className="flex min-h-dvh flex-col bg-background">
            <a className="site-skip-link" href="#main-content">Skip to content</a>
            <Navbar initialUserProfile={initialUserProfile} />
            <main id="main-content" tabIndex={-1} className="flex-1">{children}</main>
            <Footer />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
