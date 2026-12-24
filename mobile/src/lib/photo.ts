import { IMAGE_EXTENSIONS } from '@rally/shared';
import { api } from './api';
import { supabase } from './supabase';

type ContentType = keyof typeof IMAGE_EXTENSIONS;
const isAllowed = (type: string | null | undefined): type is ContentType => Boolean(type && type in IMAGE_EXTENSIONS);

export class PhotoError extends Error {}

// Uploads a picked photo straight to storage with a one-time link the API signed for this person's own folder, and returns the
// path to save with PATCH /v1/me. The picker gives a JPEG when it was asked for compression, so anything else is refused
// with a message instead of being sent to fail at the API.
export async function uploadProfilePhoto(asset: { uri: string; mimeType?: string | null }): Promise<string> {
  const contentType = asset.mimeType ?? 'image/jpeg';
  if (!isAllowed(contentType)) throw new PhotoError('Choose a JPEG, PNG or WebP photo.');
  const link = await api.post<{ bucket: string; path: string; token: string }>('/me/photo-upload', { contentType });
  const body = await (await fetch(asset.uri)).blob();
  const { error } = await supabase.storage.from(link.bucket).uploadToSignedUrl(link.path, link.token, body, { contentType });
  if (error) throw new PhotoError('The photo could not be uploaded. Check your connection and try again.');
  return link.path;
}
