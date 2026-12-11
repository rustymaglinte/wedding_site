/**
 * Database backup: `pg_dump` (custom format) streamed to a PRIVATE S3/R2 bucket,
 * then backups older than BACKUP_RETENTION_DAYS are deleted.
 *
 *   node apps/api/dist/backup.js
 *
 * Runs as a daily Railway cron job (same Docker image). Restore with:
 *   pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" wedding-<timestamp>.dump
 */
import { spawn } from 'node:child_process';
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { loadEnv } from '../config/env';

export interface BackupResult {
  key: string;
  bytes: number;
  deleted: string[];
}

export async function runBackup(env = loadEnv(), now = new Date()): Promise<BackupResult> {
  if (!env.BACKUP_S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw new Error(
      'Set BACKUP_S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY to run backups',
    );
  }
  const s3 = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: Boolean(env.S3_ENDPOINT), // R2 / MinIO style endpoints
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const key = `${env.BACKUP_PREFIX}wedding-${stamp}.dump`;

  // pg_dump writes to stdout; stream it straight to the bucket (no temp file).
  const dump = spawn(
    'pg_dump',
    ['--format=custom', '--no-owner', '--no-privileges', env.DATABASE_URL],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let stderr = '';
  dump.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const exited = new Promise<number>((resolve, reject) => {
    dump.on('error', reject); // e.g. pg_dump not installed
    dump.on('close', (code) => resolve(code ?? 1));
  });

  let bytes = 0;
  dump.stdout.on('data', (chunk: Buffer) => (bytes += chunk.length));
  const upload = new Upload({
    client: s3,
    params: {
      Bucket: env.BACKUP_S3_BUCKET,
      Key: key,
      Body: dump.stdout,
      ContentType: 'application/octet-stream',
    },
  });

  const [code] = await Promise.all([exited, upload.done()]);
  if (code !== 0 || bytes === 0) {
    // Don't leave a broken file looking like a good backup.
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: env.BACKUP_S3_BUCKET,
        Delete: { Objects: [{ Key: key }] },
      }),
    );
    throw new Error(`pg_dump failed (exit ${code}): ${stderr.trim() || 'no output'}`);
  }

  // Retention: delete backups older than N days.
  const cutoff = now.getTime() - env.BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const old: string[] = [];
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: env.BACKUP_S3_BUCKET,
        Prefix: env.BACKUP_PREFIX,
        ContinuationToken: token,
      }),
    );
    for (const obj of page.Contents ?? []) {
      if (obj.Key && obj.Key !== key && obj.LastModified && obj.LastModified.getTime() < cutoff)
        old.push(obj.Key);
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  for (let i = 0; i < old.length; i += 1000) {
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: env.BACKUP_S3_BUCKET,
        Delete: { Objects: old.slice(i, i + 1000).map((Key) => ({ Key })) },
      }),
    );
  }

  return { key, bytes, deleted: old };
}

// Run when executed directly (not when imported by tests).
if (process.argv[1]?.endsWith('backup.js') || process.argv[1]?.endsWith('backup.ts')) {
  runBackup()
    .then(({ key, bytes, deleted }) => {
      console.log(
        `Backup OK: ${key} (${(bytes / 1024).toFixed(1)} KB); removed ${deleted.length} old backup(s)`,
      );
    })
    .catch((err: unknown) => {
      console.error('Backup FAILED:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
