// app/admin/gems/page.tsx

import { getAdminGems } from '@/lib/admin/queries';
import { GemsManagementClient } from '@/components/admin/GemsManagementClient';

export const metadata = {
  title: 'Manage Places',
  description: 'Find and manage place listings on HiddenGems Nepal.',
};

export default async function AdminGemsPage({ searchParams }: { searchParams: Promise<{ district?: string | string[] }> }) {
  const [gems, { district }] = await Promise.all([getAdminGems(), searchParams]);
  const districtSlug = typeof district === 'string' ? district : undefined;

  return <GemsManagementClient key={districtSlug ?? ''} initialPlaces={gems} districtSlug={districtSlug} />;
}
