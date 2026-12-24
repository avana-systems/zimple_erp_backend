import { Readable } from 'stream';

/** Where uploaded files physically live. Keys are validated by MediaStorageService before they reach a driver. */
export interface MediaStorageDriver {
  readonly name: string;
  /** private: never cached by browsers / CDNs and encrypted at rest (KYC documents). */
  save(key: string, data: Buffer, contentType: string, options?: { private?: boolean }): Promise<void>;
  /** Null when the file does not exist. */
  read(key: string): Promise<Buffer | null>;
  /** Null when the file does not exist. */
  stream(key: string): Promise<{ stream: Readable; size: number | null } | null>;
  copy(fromKey: string, toKey: string): Promise<void>;
  /** A missing file is not an error. */
  remove(key: string): Promise<void>;
  /** Default public URL when MEDIA_PUBLIC_BASE_URL is not set. */
  defaultUrl(key: string): string;
}
