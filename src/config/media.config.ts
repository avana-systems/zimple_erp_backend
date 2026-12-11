import { registerAs } from '@nestjs/config';
import { resolve } from 'path';

export type MediaDriver = 's3' | 'local';

export interface MediaS3Config {
  bucket: string;
  region: string;
  /** Key prefix inside the bucket, e.g. "zimple/prod" (no leading / trailing slash). */
  prefix: string;
  /** S3-compatible endpoint (MinIO, R2, LocalStack); empty = AWS. */
  endpoint: string;
  /** Path-style URLs (needed by most S3-compatible stores). */
  forcePathStyle: boolean;
  /** Static keys; empty = the AWS default chain (IAM role, ECS task role, ~/.aws, env). */
  accessKeyId: string;
  secretAccessKey: string;
}

export interface MediaConfig {
  /** s3 (default when MEDIA_S3_BUCKET is set) or local (development without AWS). */
  driver: MediaDriver;
  /** Local driver folder. */
  dir: string;
  /**
   * Base URL clients load files from, e.g. a CloudFront distribution in front of the bucket.
   * Empty: S3 driver uses the bucket's own URL; local driver uses "<API_PREFIX>/media" on this server.
   */
  publicBaseUrl: string;
  /** Largest image accepted, in bytes. */
  maxImageBytes: number;
  s3: MediaS3Config;
}

export default registerAs('media', (): MediaConfig => {
  const bucket = process.env.MEDIA_S3_BUCKET ?? '';

  return {
    driver: ((process.env.MEDIA_DRIVER || (bucket ? 's3' : 'local')).toLowerCase() as MediaDriver),
    dir: resolve(process.env.MEDIA_DIR || 'storage/media'),
    publicBaseUrl: (process.env.MEDIA_PUBLIC_BASE_URL ?? '').replace(/\/+$/, ''),
    maxImageBytes: Number(process.env.MEDIA_MAX_IMAGE_BYTES ?? 5 * 1024 * 1024),
    s3: {
      bucket,
      region: process.env.MEDIA_S3_REGION || process.env.AWS_REGION || 'ap-south-1',
      prefix: (process.env.MEDIA_S3_PREFIX ?? '').replace(/^\/+|\/+$/g, ''),
      endpoint: process.env.MEDIA_S3_ENDPOINT ?? '',
      forcePathStyle: (process.env.MEDIA_S3_FORCE_PATH_STYLE ?? 'false').toLowerCase() === 'true',
      accessKeyId: process.env.MEDIA_S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.MEDIA_S3_SECRET_ACCESS_KEY ?? '',
    },
  };
});
