export type ProvisioningState =
  | 'pending'
  | 'creating_project'
  | 'waiting_for_project'
  | 'applying_schema'
  | 'storing_keys'
  | 'seeding'
  | 'active'
  | 'failed'
  | 'suspended'
  /** Signed up; waits for the owner to connect the member's own database. */
  | 'waiting_for_owner';

/** A customer's row in the control plane (never includes the encrypted key). */
export interface TenantRecord {
  id: string;
  owner_user_id: string;
  owner_email: string;
  slug: string;
  full_name: string;
  business_name: string | null;
  job_title: string | null;
  phone: string | null;
  card_uid: string | null;
  /** shared: rows in the central project (default); dedicated: a Supabase project of their own. */
  database_mode: 'shared' | 'dedicated';
  /** velox: the database is Velox's; customer: a Supabase project in the member's own account, connected by the owner. */
  database_owner: 'velox' | 'customer';
  project_ref: string | null;
  project_name: string | null;
  project_region: string;
  project_status: string | null;
  project_url: string | null;
  publishable_key: string | null;
  schema_version: string | null;
  provisioning_state: ProvisioningState;
  provisioning_error: string | null;
  provisioning_attempts: number;
  created_at: string;
  updated_at: string;
  activated_at: string | null;
  /** Owner's records about the member's card (never shown to the member). */
  card_model: string | null;
  card_given_on: string | null;
  owner_note: string | null;
  /** Last usage check: database size (own databases only) and stored files. */
  usage_database_bytes: number | null;
  usage_file_bytes: number | null;
  usage_file_count: number | null;
  usage_checked_at: string | null;
  /** Why the last check could not reach the member's own database, if it failed. */
  database_check_error: string | null;
}

/** What a browser may know about a customer's workspace setup. */
export interface ProvisioningStatus {
  state: ProvisioningState;
  error: string | null;
  stalled: boolean;
  slug: string;
  /** Shared-database member (no project of their own to create). */
  shared: boolean;
  /** The member's data goes into a database of their own that the Velox team connects. */
  ownDatabase: boolean;
}

export interface DirectoryListing {
  tenant_id: string;
  slug: string;
  full_name: string;
  business_name: string | null;
  job_title: string | null;
  industry: string | null;
  city: string | null;
  bio: string | null;
  avatar_url: string | null;
  tags: string[];
  is_listed: boolean;
  updated_at: string;
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** Where a browser uploads one file straight into a customer's own storage. */
export interface SignedUploadTarget {
  url: string;
  publishableKey: string;
  bucket: string;
  /** The path the server saves (what the browser sends back after uploading). */
  path: string;
  /** The full storage path the one-time token is for (includes the member folder in shared mode). */
  uploadPath: string;
  token: string;
}
