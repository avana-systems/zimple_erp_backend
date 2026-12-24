import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, NoSuchKey, NotFound, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import { MediaS3Config } from '../../config/media.config';
import { MediaStorageDriver } from './media-storage.driver';

/** Files are written once under random names, so they can be cached for a year. */
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** Uploaded files in an S3 bucket (or an S3-compatible store via MEDIA_S3_ENDPOINT). */
export class S3StorageDriver implements MediaStorageDriver {
  readonly name = 's3';
  private readonly client: S3Client;

  constructor(private readonly config: MediaS3Config) {
    this.client = new S3Client({
      region: config.region,
      ...(config.endpoint && { endpoint: config.endpoint }),
      forcePathStyle: config.forcePathStyle,
      ...(config.accessKeyId && config.secretAccessKey && { credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } }),
    });
  }

  async save(key: string, data: Buffer, contentType: string, options?: { private?: boolean }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: this.objectKey(key),
        Body: data,
        ContentType: contentType,
        CacheControl: options?.private ? 'private, no-store' : CACHE_CONTROL,
        ...(options?.private && { ServerSideEncryption: 'AES256' as const }),
      }),
    );
  }

  async read(key: string): Promise<Buffer | null> {
    const found = await this.get(key);

    if (!found) return null;

    const chunks: Buffer[] = [];

    for await (const chunk of found.stream) chunks.push(Buffer.from(chunk as Uint8Array));

    return Buffer.concat(chunks);
  }

  async stream(key: string): Promise<{ stream: Readable; size: number | null } | null> {
    return this.get(key);
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.config.bucket,
        Key: this.objectKey(toKey),
        CopySource: `${this.config.bucket}/${this.objectKey(fromKey).split('/').map(encodeURIComponent).join('/')}`,
        CacheControl: CACHE_CONTROL,
        MetadataDirective: 'COPY',
      }),
    );
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: this.objectKey(key) }));
  }

  defaultUrl(key: string): string {
    const objectKey = this.objectKey(key);

    if (this.config.endpoint) return `${this.config.endpoint.replace(/\/+$/, '')}/${this.config.bucket}/${objectKey}`;

    return `https://${this.config.bucket}.s3.${this.config.region}.amazonaws.com/${objectKey}`;
  }

  private objectKey(key: string): string {
    return this.config.prefix ? `${this.config.prefix}/${key}` : key;
  }

  private async get(key: string): Promise<{ stream: Readable; size: number | null } | null> {
    try {
      const out = await this.client.send(new GetObjectCommand({ Bucket: this.config.bucket, Key: this.objectKey(key) }));

      return { stream: out.Body as Readable, size: out.ContentLength ?? null };
    } catch (error) {
      if (error instanceof NoSuchKey || error instanceof NotFound) return null;
      throw error;
    }
  }
}
