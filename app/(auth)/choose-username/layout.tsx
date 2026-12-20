import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Choose a Username',
  description: 'Choose the public username that appears on your HiddenGems Nepal profile and contributions.',
};

export default function ChooseUsernameLayout({ children }: { children: React.ReactNode }) {
  return children;
}
