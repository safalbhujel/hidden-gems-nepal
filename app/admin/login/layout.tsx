import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin Log In',
  description: 'Sign in to the HiddenGems Nepal administration console.',
};

export default function AdminLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
