import { Controller, Get, Header, NotFoundException, Param, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth/decorators';
import { MediaStorageService, isPrivateMediaKey } from './media-storage.service';

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

/**
 * Serves uploaded media through the API (local driver, or proxied from S3). With S3 + MEDIA_PUBLIC_BASE_URL (CloudFront)
 * clients load images straight from the CDN and never hit this route. Public so <img> tags work:
 * file names are random UUIDs that are only handed out to signed-in users, and the files are product pack shots.
 */
@ApiTags('Media')
@Controller('media')
export class MediaController {
  constructor(private readonly storage: MediaStorageService) {}

  @Public()
  @SkipThrottle()
  @Get(':folder/:file')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'An uploaded file (item image), by the url returned with it' })
  @ApiParam({ name: 'folder', example: 'item-images' })
  @ApiParam({ name: 'file', example: '3f0c9a8e-5b8f-4a43-9a51-7f2d0e7c1a10.webp' })
  async file(@Param('folder') folder: string, @Param('file') file: string): Promise<StreamableFile> {
    const key = `${folder}/${file}`;

    // Personal documents (KYC) are only served through their own permission-checked endpoints.
    if (isPrivateMediaKey(key)) throw new NotFoundException({ message: 'File not found', details: { code: 'MEDIA_NOT_FOUND' } });

    const { stream, size } = await this.storage.stream(key);

    return new StreamableFile(stream, { type: MIME[file.split('.').pop() ?? ''] ?? 'application/octet-stream', ...(size !== null && { length: size }) });
  }
}
