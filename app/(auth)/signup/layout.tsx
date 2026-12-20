import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign Up',
  description: 'Create a HiddenGems Nepal account to save local places and share your own discoveries.',
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
