import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'stream';
import { AppConfig } from '../../config/app.config';
import { MediaConfig } from '../../config/media.config';
import { LocalStorageDriver } from './local-storage.driver';
import { MediaStorageDriver } from './media-storage.driver';
import { S3StorageDriver } from './s3-storage.driver';

/**
 * Storage keys are a top folder, optional sub-folders and a random file name, nothing a client chose:
 * "item-images/<uuid>.webp", "employee-documents/<business>/<employee>/id-proof/<uuid>.pdf".
 * Segments are lowercase letters, digits and dashes only (no dots, so no path traversal).
 */
export const MEDIA_KEY_PATTERN = /^[a-z-]+(\/[0-9a-z-]{1,64}){0,4}\/[0-9a-f-]{36}\.(png|jpg|webp|pdf)$/;

/**
 * Folders holding personal documents: never served by the public /media route, never given a URL, saved with
 * no-store caching and server-side encryption. Their keys stay on the server; files go out only through an
 * authenticated, permission-checked endpoint.
 */
export const PRIVATE_MEDIA_FOLDERS = ['employee-documents'] as const;

export const isPrivateMediaKey = (key: string): boolean => PRIVATE_MEDIA_FOLDERS.some((folder) => key.startsWith(`${folder}/`));

const notFound = () => new NotFoundException({ message: 'File not found', details: { code: 'MEDIA_NOT_FOUND' } });

/**
 * Uploaded files (item pack shots). Production: an S3 bucket (MEDIA_DRIVER=s3), served to clients from
 * MEDIA_PUBLIC_BASE_URL (CloudFront) or the bucket URL. Development without AWS: local disk (MEDIA_DRIVER=local).
 */
@Injectable()
export class MediaStorageService implements OnModuleInit {
  private readonly logger = new Logger('MediaStorage');
  private readonly config: MediaConfig;
  private readonly driver: MediaStorageDriver;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<MediaConfig>('media');

    const apiPrefix = config.getOrThrow<AppConfig>('app').apiPrefix.replace(/^\/+|\/+$/g, '');

    if (this.config.driver === 's3') {
      if (!this.config.s3.bucket) throw new Error('MEDIA_DRIVER=s3 needs MEDIA_S3_BUCKET');
      this.driver = new S3StorageDriver(this.config.s3);
    } else {
      this.driver = new LocalStorageDriver(this.config.dir, apiPrefix);
    }
  }

  onModuleInit() {
    const where = this.driver.name === 's3' ? `s3://${this.config.s3.bucket}/${this.config.s3.prefix}` : this.config.dir;

    this.logger.log(`Media storage: ${this.driver.name} (${where})`);
    if (this.driver.name === 'local' && process.env.NODE_ENV === 'production') {
      this.logger.warn('Media storage is local disk in production; set MEDIA_S3_BUCKET to store images in S3');
    }
  }

  get maxImageBytes(): number {
    return this.config.maxImageBytes;
  }

  save(key: string, data: Buffer, contentType: string): Promise<void> {
    return this.driver.save(this.check(key), data, contentType, { private: isPrivateMediaKey(key) });
  }

  async read(key: string): Promise<Buffer> {
    const data = await this.driver.read(this.check(key));

    if (!data) throw notFound();

    return data;
  }

  async stream(key: string): Promise<{ stream: Readable; size: number | null }> {
    const found = await this.driver.stream(this.check(key));

    if (!found) throw notFound();

    return found;
  }

  copy(fromKey: string, toKey: string): Promise<void> {
    return this.driver.copy(this.check(fromKey), this.check(toKey));
  }

  /** Best effort: runs after DB commits / on rollback, so a failure is logged, not thrown. */
  async remove(key: string): Promise<void> {
    try {
      await this.driver.remove(this.check(key));
    } catch (error) {
      this.logger.warn(`Could not delete ${key}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Where clients load the file from. */
  url(key: string): string {
    if (isPrivateMediaKey(key)) throw new Error(`No public URL for private media ${key}`);

    return this.config.publicBaseUrl ? `${this.config.publicBaseUrl}/${this.prefixed(key)}` : this.driver.defaultUrl(key);
  }

  private prefixed(key: string): string {
    return this.driver.name === 's3' && this.config.s3.prefix ? `${this.config.s3.prefix}/${key}` : key;
  }

  private check(key: string): string {
    if (!MEDIA_KEY_PATTERN.test(key)) throw notFound();

    return key;
  }
}
