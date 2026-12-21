import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SignedUploadTarget } from '@/types/platform';

// Browser side of signed uploads: the Velox server issues a one-time token for one
// path, and the file goes straight to storage (not through our server, so large
// brochures and photos are fine).

const clients = new Map<string, SupabaseClient>();

function uploadClient(target: SignedUploadTarget): SupabaseClient {
  const key = `${target.url}|${target.publishableKey}`;
  let client = clients.get(key);
  if (!client) {
    client = createClient(target.url, target.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `velox-upload-${clients.size}`,
      },
    });
    clients.set(key, client);
  }
  return client;
}

export async function uploadToSignedTarget(target: SignedUploadTarget, file: File): Promise<string> {
  const { error } = await uploadClient(target)
    .storage.from(target.bucket)
    .uploadToSignedUrl(target.uploadPath || target.path, target.token, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  // The server stores and checks the member-relative path.
  return target.path;
}
