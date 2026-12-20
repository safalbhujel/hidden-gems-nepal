import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Log In',
  description: 'Log in to save places, share travel tips, and contribute to HiddenGems Nepal.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
