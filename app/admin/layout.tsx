// app/admin/layout.tsx

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin Console',
  description: 'Access the HiddenGems Nepal tools for managing listings and moderating contributions.',
};

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-h-screen bg-[#FAF8F5] text-[#1A1A1A] antialiased">{children}</div>;
}
