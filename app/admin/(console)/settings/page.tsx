// app/admin/settings/page.tsx

import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';

export const metadata = {
  title: 'Admin Settings',
  description: 'Manage administration preferences and sign-in settings for HiddenGems Nepal.',
};

export default function AdminSettingsPage() {
  return <AdminSettingsClient />;
}
