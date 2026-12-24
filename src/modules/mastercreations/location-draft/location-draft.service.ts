import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { LocationDraftQueryDto, SaveLocationDraftDto, UpdateLocationDraftDto } from './location-draft.dto';
import { LocationDraftModel } from './location-draft.model';

const MAX_DRAFTS_PER_USER = 20;

/** "Save as Draft": unvalidated branch forms, each visible only to the owner / employee who saved it. */
@Injectable()
export class LocationDraftService {
  constructor(
    @InjectModel(LocationDraftModel) private readonly drafts: typeof LocationDraftModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(auth: BusinessAuthUser, q: LocationDraftQueryDto) {
    return this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId, ...(q.location_master_id && { location_master_id: q.location_master_id }) },
      order: [['updated_at', 'DESC']],
    });
  }

  async get(auth: BusinessAuthUser, id: string) {
    const draft = await this.drafts.findOne({ where: { business_id: auth.businessId, id, created_by: auth.actorId } });

    if (!draft) throw new NotFoundException({ message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } });

    return draft;
  }

  async create(auth: BusinessAuthUser, dto: SaveLocationDraftDto) {
    if (dto.location_master_id) {
      const [location] = await this.sequelize.query('SELECT 1 FROM mastercreations.location_master WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, dto.location_master_id],
        type: QueryTypes.SELECT,
      });

      if (!location) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND', field: 'location_master_id' } });
    }

    // Keep the list short: the oldest drafts go first once a user has many.
    const old = await this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId },
      attributes: ['id'],
      order: [['updated_at', 'DESC']],
      offset: MAX_DRAFTS_PER_USER - 1,
    });

    if (old.length) await this.drafts.destroy({ where: { business_id: auth.businessId, id: old.map((d) => d.id) } });

    return this.drafts.create({
      business_id: auth.businessId,
      location_master_id: dto.location_master_id ?? null,
      draft_title: dto.draft_title ?? this.title(dto.payload),
      payload: dto.payload,
      created_by: auth.actorId,
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateLocationDraftDto) {
    const draft = await this.get(auth, id);

    return draft.update({ payload: dto.payload, draft_title: dto.draft_title ?? this.title(dto.payload) ?? draft.draft_title, updated_by: auth.actorId });
  }

  async remove(auth: BusinessAuthUser, id: string): Promise<void> {
    await (await this.get(auth, id)).destroy();
  }

  private title(payload: Record<string, unknown>): string | null {
    return typeof payload.location_name === 'string' && payload.location_name.trim() ? payload.location_name.trim().slice(0, 120) : null;
  }
}
