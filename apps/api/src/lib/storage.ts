import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Env } from '../config/env';

/** Where uploaded photos live. Keys look like `weddings/<weddingId>/<random>.webp`. */
export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<{ url: string }>;
  delete(key: string): Promise<void>;
}

/** Local disk (development, or a mounted Railway volume). Served by the API at /uploads. */
export class LocalStorage implements Storage {
  constructor(
    private readonly dir: string,
    private readonly publicPath = '/uploads',
  ) {}

  async put(key: string, body: Buffer) {
    const file = this.resolve(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
    return { url: `${this.publicPath}/${key}` };
  }

  async delete(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }

  /** Refuses keys that would escape the upload directory. */
  private resolve(key: string) {
    const root = path.resolve(this.dir);
    const file = path.resolve(root, key);
    if (!file.startsWith(root + path.sep)) throw new Error(`Invalid storage key: ${key}`);
    return file;
  }
}

/** S3-compatible object storage (Cloudflare R2, AWS S3, Backblaze B2…). */
export class S3Storage implements Storage {
  private readonly client: S3Client;
  constructor(
    private readonly bucket: string,
    private readonly publicUrl: string,
    options: { endpoint?: string; region: string; accessKeyId: string; secretAccessKey: string },
  ) {
    this.client = new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      forcePathStyle: Boolean(options.endpoint), // R2 / MinIO style endpoints
      credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
    });
  }

  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        // Keys are unique per upload, so files never change: cache forever.
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    return { url: `${this.publicUrl.replace(/\/$/, '')}/${key}` };
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

export function createStorage(env: Env): Storage {
  if (env.STORAGE_DRIVER === 's3') {
    return new S3Storage(env.S3_BUCKET!, env.S3_PUBLIC_URL!, {
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    });
  }
  return new LocalStorage(env.UPLOAD_DIR);
}
