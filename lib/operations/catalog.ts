type Field = { name: string; label: string; type?: 'area' | 'number' | 'checkbox' | 'url'; required?: boolean }
type View = { title: string; description: string; table: string; key: string; searchable?: string; columns: string[]; fields?: Field[]; create?: boolean }

const name: Field = { name: 'name', label: 'Name', required: true }
const slug: Field = { name: 'slug', label: 'URL slug', required: true }
const active: Field = { name: 'is_active', label: 'Active', type: 'checkbox' }

export const views = {
  places: {
    title: 'Places', description: 'Review submissions, update destination details, and moderate publication.', table: 'places',
    key: 'name', searchable: 'name', columns: ['name', 'status', 'average_rating', 'review_count', 'updated_at'], create: true,
    fields: [
      name, slug, { name: 'description', label: 'Description', type: 'area', required: true },
      { name: 'why_special', label: 'Why it’s special', type: 'area' },
      { name: 'category_id', label: 'Category' }, { name: 'district_id', label: 'District' },
      { name: 'difficulty', label: 'Difficulty' }, { name: 'budget', label: 'Budget' },
      { name: 'best_time', label: 'Best time' }, { name: 'best_season', label: 'Best season' },
      { name: 'travel_tips', label: 'Travel tips', type: 'area' },
      { name: 'map_url', label: 'Map address or URL' }, { name: 'hidden_score', label: 'Hidden score', type: 'number' },
      { name: 'latitude', label: 'Latitude', type: 'number' }, { name: 'longitude', label: 'Longitude', type: 'number' },
    ],
  },
  'deleted-places': {
    title: 'Deleted bin', description: 'Restore places to their previous publication status.', table: 'places',
    key: 'name', searchable: 'name', columns: ['name', 'status', 'deleted_at'],
  },
  reviews: { title: 'Reviews', description: 'Moderate published ratings and visitor reviews.', table: 'reviews', key: 'comment', searchable: 'comment', columns: ['comment', 'rating', 'place_id', 'created_at'] },
  comments: { title: 'Comments', description: 'Review and remove follow-up comments for a destination.', table: 'comments', key: 'comment', columns: ['comment', 'username', 'created_at'] },
  media: {
    title: 'Photos & video', description: 'Manage photo records and the display order of destination galleries.', table: 'place_images',
    key: 'image_url', columns: ['image_url', 'place_id', 'sort_order', 'created_at'], create: true,
    fields: [{ name: 'place_id', label: 'Destination ID', required: true }, { name: 'image_url', label: 'Photo URL', required: true }, { name: 'sort_order', label: 'Display order', type: 'number', required: true }],
  },
  storage: { title: 'Storage', description: 'Find uploaded originals, check their references, and remove unused files.', table: 'storage', key: 'name', searchable: 'name', columns: ['name', 'created_at', 'referenced'] },
  categories: {
    title: 'Categories', description: 'Manage public destination categories.', table: 'categories', key: 'name', searchable: 'name',
    columns: ['name', 'slug', 'is_active'], create: true, fields: [name, slug, { name: 'description', label: 'Description', type: 'area' }, { name: 'icon', label: 'Icon' }, active],
  },
  districts: {
    title: 'Districts', description: 'Maintain the district information used by submissions and Explore.', table: 'districts', key: 'name', searchable: 'name',
    columns: ['name', 'slug', 'province_id'], create: true, fields: [name, slug, { name: 'province_id', label: 'Province', required: true }],
  },
  provinces: {
    title: 'Provinces', description: 'Manage the provinces that group districts.', table: 'provinces', key: 'name', searchable: 'name',
    columns: ['name', 'slug'], fields: [name, slug], create: true,
  },
  tags: {
    title: 'Tags', description: 'Maintain tag metadata and organize destinations.', table: 'tags', key: 'name', searchable: 'name',
    columns: ['name', 'slug', 'is_active'], fields: [name, slug, active], create: true,
  },
  users: {
    title: 'Accounts', description: 'Review account status and suspend or restore access.', table: 'users',
    key: 'email', columns: ['email', 'username', 'created_at', 'banned_until', 'admin'],
  },
  profiles: {
    title: 'Profiles', description: 'Moderate public names, bios, and avatars.', table: 'profiles', key: 'username', searchable: 'username',
    columns: ['username', 'full_name', 'bio', 'created_at'],
    fields: [{ name: 'username', label: 'Username', required: true }, { name: 'full_name', label: 'Display name' }, { name: 'bio', label: 'Bio', type: 'area' }, { name: 'avatar_url', label: 'Avatar URL or preset' }],
  },
  audit: {
    title: 'Audit log', description: 'Inspect the recorded history of staff changes.', table: 'admin_audit_logs', key: 'action',
    columns: ['created_at', 'actor_id', 'action', 'resource', 'target_ids', 'changed_fields'],
  },
} satisfies Record<string, View>

export type Section = keyof typeof views
export function getView(section: Section): View { return views[section] }
export function isSection(key: string): key is Section { return Object.hasOwn(views, key) }

export const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'DRAFT', 'ARCHIVED'] as const
