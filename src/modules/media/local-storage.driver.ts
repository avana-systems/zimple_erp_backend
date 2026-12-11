import { createReadStream, promises as fs } from 'fs';
import { dirname, join } from 'path';
import { Readable } from 'stream';
import { MediaStorageDriver } from './media-storage.driver';

/** Development fallback: files under MEDIA_DIR, served by this API at <API_PREFIX>/media. Not for multi-host production. */
export class LocalStorageDriver implements MediaStorageDriver {
  readonly name = 'local';

  constructor(
    private readonly dir: string,
    private readonly apiPrefix: string,
  ) {}

  async save(key: string, data: Buffer): Promise<void> {
    const path = join(this.dir, key);

    await fs.mkdir(dirname(path), { recursive: true });
    await fs.writeFile(path, data, { flag: 'wx' });
  }

  async read(key: string): Promise<Buffer | null> {
    try {
      return await fs.readFile(join(this.dir, key));
    } catch {
      return null;
    }
  }

  async stream(key: string): Promise<{ stream: Readable; size: number | null } | null> {
    const path = join(this.dir, key);

    try {
      const stat = await fs.stat(path);

      return { stream: createReadStream(path), size: stat.size };
    } catch {
      return null;
    }
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    const target = join(this.dir, toKey);

    await fs.mkdir(dirname(target), { recursive: true });
    await fs.copyFile(join(this.dir, fromKey), target);
  }

  async remove(key: string): Promise<void> {
    await fs.rm(join(this.dir, key), { force: true });
  }

  defaultUrl(key: string): string {
    return `/${this.apiPrefix}/media/${key}`;
  }
}
