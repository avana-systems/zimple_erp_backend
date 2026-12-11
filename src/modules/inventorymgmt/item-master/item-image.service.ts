import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException, UnsupportedMediaTypeException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { sniffImage } from '../../../common/utils/image.util';
import { MediaStorageService } from '../../media/media-storage.service';
import { UpdateItemImageDto, UploadItemImageDto } from './item-master.dto';
import { ItemMasterImageModel, ItemMasterModel } from './item-master.model';
import { ItemMasterService } from './item-master.service';

/** Most images one item may have. */
export const MAX_IMAGES_PER_ITEM = 10;

/** What multer hands over for an uploaded file (memory storage). */
export interface UploadedImageFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/**
 * "Digital Catalog Visuals & Media": pack shots of an item. The type is read from the file's bytes (PNG, JPEG, WebP),
 * never trusted from the client; the file name on disk is a random UUID. One image per item is primary.
 */
@Injectable()
export class ItemImageService {
  constructor(
    @InjectModel(ItemMasterImageModel) private readonly images: typeof ItemMasterImageModel,
    @InjectModel(ItemMasterModel) private readonly itemModel: typeof ItemMasterModel,
    private readonly items: ItemMasterService,
    private readonly storage: MediaStorageService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, itemId: string) {
    await this.items.get(businessId, itemId);

    return this.views(businessId, itemId);
  }

  async upload(auth: BusinessAuthUser, itemId: string, file: UploadedImageFile | undefined, dto: UploadItemImageDto) {
    if (!file?.buffer?.length) throw new BadRequestException({ message: 'Attach the image as the "file" field', details: { code: 'FILE_REQUIRED', field: 'file' } });
    if (file.size > this.storage.maxImageBytes) {
      throw new PayloadTooLargeException({
        message: `Image is larger than ${Math.round(this.storage.maxImageBytes / 1024 / 1024)} MB`,
        details: { code: 'IMAGE_TOO_LARGE', field: 'file', max_bytes: this.storage.maxImageBytes },
      });
    }

    const image = sniffImage(file.buffer);

    if (!image) throw new UnsupportedMediaTypeException({ message: 'Upload a PNG, JPG or WEBP image', details: { code: 'IMAGE_TYPE_UNSUPPORTED', field: 'file' } });

    await this.items.get(auth.businessId, itemId);

    const key = `item-images/${randomUUID()}.${image.ext}`;

    await this.storage.save(key, file.buffer, image.mime);
    try {
      await this.sequelize.transaction(async (transaction) => {
        await this.lockItem(auth.businessId, itemId, transaction);

        const existing = await this.images.findAll({ where: { business_id: auth.businessId, item_master_id: itemId }, transaction });

        if (existing.length >= MAX_IMAGES_PER_ITEM) {
          throw new BadRequestException({ message: `An item can have up to ${MAX_IMAGES_PER_ITEM} images`, details: { code: 'IMAGE_LIMIT' } });
        }

        const primary = dto.is_primary ?? existing.length === 0;

        if (primary) await this.images.update({ is_primary: false }, { where: { business_id: auth.businessId, item_master_id: itemId }, transaction });
        await this.images.create(
          {
            business_id: auth.businessId,
            item_master_id: itemId,
            image_view: dto.image_view ?? (existing.length === 0 ? 'front' : 'other'),
            is_primary: primary,
            sort_order: existing.reduce((max, img) => Math.max(max, img.sort_order), -1) + 1,
            storage_key: key,
            file_name: (file.originalname || `image.${image.ext}`).slice(0, 200),
            mime_type: image.mime,
            file_size: file.size,
            width_px: image.width,
            height_px: image.height,
            created_by: auth.actorId,
          },
          { transaction },
        );
      });
    } catch (error) {
      await this.storage.remove(key);
      throw error;
    }

    return this.views(auth.businessId, itemId);
  }

  async update(auth: BusinessAuthUser, itemId: string, imageId: string, dto: UpdateItemImageDto) {
    await this.sequelize.transaction(async (transaction) => {
      await this.lockItem(auth.businessId, itemId, transaction);

      const image = await this.find(auth.businessId, itemId, imageId, transaction);

      if (dto.is_primary === true && !image.is_primary) {
        await this.images.update({ is_primary: false }, { where: { business_id: auth.businessId, item_master_id: itemId }, transaction });
      }
      await image.update(
        {
          ...(dto.image_view !== undefined && { image_view: dto.image_view }),
          ...(dto.sort_order !== undefined && { sort_order: dto.sort_order }),
          ...(dto.is_primary !== undefined && { is_primary: dto.is_primary }),
          updated_by: auth.actorId,
        },
        { transaction },
      );
      if (dto.is_primary === false) await this.promoteNext(auth.businessId, itemId, image.id, transaction);
    });

    return this.views(auth.businessId, itemId);
  }

  async remove(auth: BusinessAuthUser, itemId: string, imageId: string) {
    const key = await this.sequelize.transaction(async (transaction) => {
      await this.lockItem(auth.businessId, itemId, transaction);

      const image = await this.find(auth.businessId, itemId, imageId, transaction);

      await image.destroy({ transaction });
      if (image.is_primary) await this.promoteNext(auth.businessId, itemId, null, transaction);

      return image.storage_key;
    });

    // After the commit: a failed delete leaves an unreferenced file, never a row without its file.
    await this.storage.remove(key);

    return this.views(auth.businessId, itemId);
  }

  private async views(businessId: string, itemId: string) {
    const rows = await this.images.findAll({ where: { business_id: businessId, item_master_id: itemId }, order: [['is_primary', 'DESC'], ['sort_order', 'ASC'], ['created_at', 'ASC']] });

    return rows.map((img) => this.items.imageView(img));
  }

  private async find(businessId: string, itemId: string, imageId: string, transaction: Transaction) {
    const image = await this.images.findOne({ where: { business_id: businessId, item_master_id: itemId, id: imageId }, transaction });

    if (!image) throw new NotFoundException({ message: 'Image not found', details: { code: 'IMAGE_NOT_FOUND' } });

    return image;
  }

  /** Serialises image changes of one item (primary flag, count limit). */
  private async lockItem(businessId: string, itemId: string, transaction: Transaction) {
    const item = await this.itemModel.findOne({ where: { business_id: businessId, id: itemId }, attributes: ['id'], lock: transaction.LOCK.UPDATE, transaction });

    if (!item) throw new NotFoundException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND' } });
  }

  /** When the primary image goes, the first remaining image takes over. */
  private async promoteNext(businessId: string, itemId: string, exceptId: string | null, transaction: Transaction) {
    const next = await this.images.findOne({
      where: { business_id: businessId, item_master_id: itemId, ...(exceptId && { id: { [Op.ne]: exceptId } }) },
      order: [['sort_order', 'ASC'], ['created_at', 'ASC']],
      transaction,
    });

    if (next) await next.update({ is_primary: true }, { transaction });
  }
}
