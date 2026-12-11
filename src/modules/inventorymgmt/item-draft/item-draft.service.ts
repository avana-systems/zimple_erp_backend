import { Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { ItemDraftQueryDto, SaveItemDraftDto, UpdateItemDraftDto } from './item-draft.dto';
import { ItemDraftModel } from './item-draft.model';

const MAX_DRAFTS_PER_USER = 50;
/** Largest stored form, so a draft cannot become a file store. */
const MAX_PAYLOAD_BYTES = 256 * 1024;

/** "Save Draft" (Ctrl+S): unvalidated item forms, each visible only to the owner / employee who saved it. */
@Injectable()
export class ItemDraftService {
  constructor(
    @InjectModel(ItemDraftModel) private readonly drafts: typeof ItemDraftModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(auth: BusinessAuthUser, q: ItemDraftQueryDto) {
    return this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId, ...(q.item_master_id && { item_master_id: q.item_master_id }) },
      order: [['updated_at', 'DESC']],
    });
  }

  async get(auth: BusinessAuthUser, id: string) {
    const draft = await this.drafts.findOne({ where: { business_id: auth.businessId, id, created_by: auth.actorId } });

    if (!draft) throw new NotFoundException({ message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } });

    return draft;
  }

  async create(auth: BusinessAuthUser, dto: SaveItemDraftDto) {
    this.assertSize(dto.payload);
    if (dto.item_master_id) {
      const [item] = await this.sequelize.query('SELECT 1 FROM inventorymgmt.item_master WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, dto.item_master_id],
        type: QueryTypes.SELECT,
      });

      if (!item) throw new NotFoundException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND', field: 'item_master_id' } });
    }

    // Keep the list short: the oldest drafts go first once a user has many.
    const mine = await this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId },
      attributes: ['id'],
      order: [['updated_at', 'DESC']],
      offset: MAX_DRAFTS_PER_USER - 1,
    });

    if (mine.length) await this.drafts.destroy({ where: { business_id: auth.businessId, id: mine.map((d) => d.id) } });

    return this.drafts.create({
      business_id: auth.businessId,
      item_master_id: dto.item_master_id ?? null,
      draft_title: dto.draft_title ?? this.title(dto.payload),
      payload: dto.payload,
      created_by: auth.actorId,
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateItemDraftDto) {
    this.assertSize(dto.payload);

    const draft = await this.get(auth, id);

    return draft.update({ payload: dto.payload, draft_title: dto.draft_title ?? this.title(dto.payload) ?? draft.draft_title, updated_by: auth.actorId });
  }

  async remove(auth: BusinessAuthUser, id: string): Promise<void> {
    const draft = await this.get(auth, id);

    await draft.destroy();
  }

  private assertSize(payload: Record<string, unknown>) {
    if (Buffer.byteLength(JSON.stringify(payload)) > MAX_PAYLOAD_BYTES) {
      throw new PayloadTooLargeException({ message: 'Draft is too large', details: { code: 'DRAFT_TOO_LARGE' } });
    }
  }

  private title(payload: Record<string, unknown>): string | null {
    return typeof payload.item_name === 'string' && payload.item_name.trim() ? payload.item_name.trim().slice(0, 120) : null;
  }
}
