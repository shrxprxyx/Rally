import { Injectable, Logger } from '@nestjs/common';
import { loadEnv } from '../../config/env.js';

export const COURT_IMAGES_BUCKET = 'court-images';

// Talks to Supabase Storage with the service-role key, which never leaves the API. The bucket is readable by
// anyone, but nobody can write to it directly: players and owners only get a link the API signed for one path.
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly env = loadEnv();
  private readonly base = `${this.env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1`;
  private readonly auth = { apikey: this.env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${this.env.SUPABASE_SERVICE_ROLE_KEY}` };

  publicUrl(path: string) {
    return `${this.base}/object/public/${COURT_IMAGES_BUCKET}/${path}`;
  }

  // One-time link to upload a file to exactly this path. The app uploads with it, e.g. supabase-js `uploadToSignedUrl`.
  async createSignedUpload(path: string) {
    const res = await fetch(`${this.base}/object/upload/sign/${COURT_IMAGES_BUCKET}/${path}`, {
      method: 'POST',
      headers: { ...this.auth, 'content-type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) throw new Error(`Storage refused to sign an upload: ${res.status} ${await res.text()}`);
    const { url, token } = (await res.json()) as { url: string; token: string };
    return { bucket: COURT_IMAGES_BUCKET, path, token, uploadUrl: `${this.base}${url}` };
  }

  // Storage answers a missing file with HTTP 400 and `statusCode: "404"` in the body, so look at the body.
  async exists(path: string): Promise<boolean> {
    const res = await fetch(`${this.base}/object/info/${COURT_IMAGES_BUCKET}/${path}`, { headers: this.auth });
    if (res.ok) return true;
    const body = (await res.json().catch(() => ({}))) as { statusCode?: string | number };
    if (Number(body.statusCode) === 404) return false;
    throw new Error(`Storage lookup failed: ${res.status}`);
  }

  // Best effort: the database row is the source of truth, so a failure here only leaves an unused file behind.
  async remove(path: string) {
    try {
      const res = await fetch(`${this.base}/object/${COURT_IMAGES_BUCKET}/${path}`, { method: 'DELETE', headers: this.auth });
      if (!res.ok) this.logger.warn(`Could not delete ${path}: ${res.status}`);
    } catch (error) {
      this.logger.warn(`Could not delete ${path}: ${String(error)}`);
    }
  }
}
