import { IMAGE_EXTENSIONS } from '@rally/shared';
import { api } from './api';
import { supabase } from './supabase';

type ContentType = keyof typeof IMAGE_EXTENSIONS;
const isAllowed = (type: string | null | undefined): type is ContentType => Boolean(type && type in IMAGE_EXTENSIONS);

export class PhotoError extends Error {}

type Asset = { uri: string; mimeType?: string | null };

// Uploads a picked photo straight to storage with a one-time link the API signed, and returns the path to save. `linkPath` is the
// API route that signs the link: the person's own folder for a profile photo, the court's folder for a court photo. The picker
// gives a JPEG when it was asked for compression, so anything else is refused with a message instead of being sent to fail.
async function uploadImage(asset: Asset, linkPath: string): Promise<string> {
  const contentType = asset.mimeType ?? 'image/jpeg';
  if (!isAllowed(contentType)) throw new PhotoError('Choose a JPEG, PNG or WebP photo.');
  const link = await api.post<{ bucket: string; path: string; token: string }>(linkPath, { contentType });
  const body = await (await fetch(asset.uri)).blob();
  const { error } = await supabase.storage.from(link.bucket).uploadToSignedUrl(link.path, link.token, body, { contentType });
  if (error) throw new PhotoError('The photo could not be uploaded. Check your connection and try again.');
  return link.path;
}

// The path to save with PATCH /v1/me.
export const uploadProfilePhoto = (asset: Asset) => uploadImage(asset, '/me/photo-upload');

// Two steps, as the API wants: upload the file, then add it to the court. A file that was uploaded but never added is only
// an unused file, so a failure in between loses nothing.
export async function addCourtPhoto(courtId: string, asset: Asset): Promise<void> {
  const path = await uploadImage(asset, `/owner/courts/${courtId}/uploads`);
  await api.post(`/owner/courts/${courtId}/images`, { path });
}
