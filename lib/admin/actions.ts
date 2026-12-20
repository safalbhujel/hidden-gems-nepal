'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { getAdminSession } from '@/lib/admin/auth';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { syncPlaceReviewMetrics } from '@/lib/supabase/interactions';
import type { AdminCategory } from '@/lib/admin/types';

export interface AdminActionResult {
  success: boolean;
  message?: string;
  error?: string;
  updatedIds?: string[];
}

function refreshPlacePages() {
  revalidatePath('/');
  revalidatePath('/explore');
  revalidatePath('/places/[slug]', 'page');
  revalidatePath('/admin', 'layout');
}

async function updatePlaceStatus(ids: string[], status: 'APPROVED' | 'REJECTED'): Promise<AdminActionResult> {
  try {
    if (!(await getAdminSession()).authenticated) {
      return { success: false, error: 'Sign in as an administrator to update places.' };
    }
    if (ids.length === 0) return { success: false, error: 'Select at least one place.' };

    const { data, error } = await createSupabaseAdminClient()
      .from('places')
      .update({ status, updated_at: new Date().toISOString() })
      .in('id', ids)
      .select('id');

    if (error) throw error;
    const updatedIds = data.map(({ id }) => id);
    if (updatedIds.length === 0) return { success: false, error: 'The selected places could not be found.' };

    refreshPlacePages();
    const verb = status === 'APPROVED' ? 'Approved' : 'Rejected';
    const count = updatedIds.length;
    return { success: true, updatedIds, message: `${verb} ${count} ${count === 1 ? 'place' : 'places'}.` };
  } catch (error) {
    console.error('[updatePlaceStatus]', error);
    return { success: false, error: 'The selected places could not be updated. Please try again.' };
  }
}

export async function approveGemAction(id: string) {
  return updatePlaceStatus([id], 'APPROVED');
}

export async function rejectGemAction(id: string) {
  return updatePlaceStatus([id], 'REJECTED');
}

export async function bulkApproveGemsAction(ids: string[]) {
  return updatePlaceStatus(ids, 'APPROVED');
}

export async function bulkRejectGemsAction(ids: string[]) {
  return updatePlaceStatus(ids, 'REJECTED');
}

export async function deleteGemAction(id: string): Promise<AdminActionResult> {
  try {
    if (!(await getAdminSession()).authenticated) {
      return { success: false, error: 'Sign in as an administrator to delete a place.' };
    }

    const { data, error } = await createSupabaseAdminClient().from('places').delete().eq('id', id).select('id');
    if (error) throw error;
    if (data.length === 0) return { success: false, error: 'The place could not be found.' };

    refreshPlacePages();
    return { success: true, message: 'Place deleted.' };
  } catch (error) {
    console.error('[deleteGemAction]', error);
    return { success: false, error: 'The place could not be deleted. Please try again.' };
  }
}

export async function deleteReviewAction(id: string): Promise<AdminActionResult> {
  try {
    if (!(await getAdminSession()).authenticated) {
      return { success: false, error: 'Sign in as an administrator to remove a review.' };
    }

    const { data, error } = await createSupabaseAdminClient().from('reviews').delete().eq('id', id).select('id, place_id');
    if (error) throw error;
    if (data.length === 0) return { success: false, error: 'The review could not be found.' };

    const refreshed = await syncPlaceReviewMetrics(data[0].place_id).catch((error) => {
      console.error('[syncPlaceReviewMetrics]', error);
      return null;
    });
    refreshPlacePages();
    return { success: true, message: refreshed ? 'Review removed.' : 'Review removed. Rating totals could not refresh.' };
  } catch (error) {
    console.error('[deleteReviewAction]', error);
    return { success: false, error: 'The review could not be removed. Please try again.' };
  }
}

function refreshCategoryPages() {
  updateTag('categories');
  revalidatePath('/admin/categories');
  revalidatePath('/');
  revalidatePath('/explore');
  revalidatePath('/submit');
}

export async function createCategoryAction(name: string, description: string): Promise<AdminActionResult & { category?: AdminCategory }> {
  try {
    if (!(await getAdminSession()).authenticated) return { success: false, error: 'Sign in as an administrator to create a category.' };

    const trimmedName = name.trim();
    const slug = trimmedName.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    if (!slug || trimmedName.length > 80 || description.length > 400) {
      return { success: false, error: 'Enter a category name of up to 80 characters and a description of up to 400 characters.' };
    }

    const { data, error } = await createSupabaseAdminClient()
      .from('categories')
      .insert({ name: trimmedName, description: description.trim() || null, slug, is_active: true })
      .select('id, name, slug, description, icon, is_active')
      .single();

    if (error?.code === '23505') return { success: false, error: 'A category with that name already exists.' };
    if (error) throw error;
    refreshCategoryPages();
    return { success: true, category: { ...data, place_count: 0 }, message: 'Category created.' };
  } catch (error) {
    console.error('[createCategoryAction]', error);
    return { success: false, error: 'The category could not be created. Please try again.' };
  }
}

export async function setCategoryActiveAction(id: string, isActive: boolean): Promise<AdminActionResult> {
  try {
    if (!(await getAdminSession()).authenticated) return { success: false, error: 'Sign in as an administrator to update categories.' };
    const { data, error } = await createSupabaseAdminClient()
      .from('categories').update({ is_active: isActive }).eq('id', id).select('id');
    if (error) throw error;
    if (data.length === 0) return { success: false, error: 'The category could not be found.' };
    refreshCategoryPages();
    return { success: true, message: isActive ? 'Category enabled.' : 'Category disabled.' };
  } catch (error) {
    console.error('[setCategoryActiveAction]', error);
    return { success: false, error: 'The category could not be updated. Please try again.' };
  }
}
