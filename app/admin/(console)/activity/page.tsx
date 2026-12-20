// app/admin/activity/page.tsx

import { getAdminStats } from '@/lib/admin/queries';
import { ActivityLogClient } from '@/components/admin/ActivityLogClient';

export const metadata = {
  title: 'Submission Activity',
  description: 'View recently submitted places and their current moderation status on HiddenGems Nepal.',
};

export default async function AdminActivityPage() {
  const stats = await getAdminStats();

  return <ActivityLogClient initialActivity={stats.recentActivity} unavailable={stats.unavailable} />;
}
