import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CustomerDraftQueryDto, SaveCustomerDraftDto, UpdateCustomerDraftDto } from './customer-draft.dto';
import { CustomerDraftModel } from './customer-draft.model';

const MAX_DRAFTS_PER_USER = 50;

/** "Save Draft": unvalidated customer forms, each visible only to the owner / employee who saved it. */
@Injectable()
export class CustomerDraftService {
  constructor(
    @InjectModel(CustomerDraftModel) private readonly drafts: typeof CustomerDraftModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(auth: BusinessAuthUser, q: CustomerDraftQueryDto) {
    return this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId, ...(q.customer_master_id && { customer_master_id: q.customer_master_id }) },
      order: [['updated_at', 'DESC']],
    });
  }

  async get(auth: BusinessAuthUser, id: string) {
    const draft = await this.drafts.findOne({ where: { business_id: auth.businessId, id, created_by: auth.actorId } });

    if (!draft) throw new NotFoundException({ message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } });

    return draft;
  }

  async create(auth: BusinessAuthUser, dto: SaveCustomerDraftDto) {
    if (dto.customer_master_id) {
      const [customer] = await this.sequelize.query('SELECT 1 FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, dto.customer_master_id],
        type: QueryTypes.SELECT,
      });

      if (!customer) throw new NotFoundException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND', field: 'customer_master_id' } });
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
      customer_master_id: dto.customer_master_id ?? null,
      draft_title: dto.draft_title ?? this.title(dto.payload),
      payload: dto.payload,
      created_by: auth.actorId,
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateCustomerDraftDto) {
    const draft = await this.get(auth, id);

    return draft.update({ payload: dto.payload, draft_title: dto.draft_title ?? this.title(dto.payload) ?? draft.draft_title, updated_by: auth.actorId });
  }

  async remove(auth: BusinessAuthUser, id: string): Promise<void> {
    const draft = await this.get(auth, id);

    await draft.destroy();
  }

  private title(payload: Record<string, unknown>): string | null {
    return typeof payload.customer_name === 'string' && payload.customer_name.trim() ? payload.customer_name.trim().slice(0, 120) : null;
  }
}
