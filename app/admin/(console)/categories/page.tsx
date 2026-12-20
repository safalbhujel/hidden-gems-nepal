// app/admin/categories/page.tsx

import { getAdminCategories } from '@/lib/admin/queries';
import { CategoriesClient } from '@/components/admin/CategoriesClient';

export const metadata = {
  title: 'Manage Categories',
  description: 'Manage the categories travelers use to browse HiddenGems Nepal.',
};

export default async function AdminCategoriesPage() {
  const categories = await getAdminCategories();

  return <CategoriesClient initialCategories={categories} />;
}
