import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { EmployeeDraftQueryDto, SaveEmployeeDraftDto, UpdateEmployeeDraftDto } from '../employee-master/employee-master.dto';
import { EmployeeDraftModel } from './employee-draft.model';

const MAX_DRAFTS_PER_USER = 20;

/** Never written to a draft: a draft is plain JSON, readable by whoever saved it. */
const SECRET_KEYS = ['password', 'new_password', 'confirm_password', 'password_confirmation', 'bank_acc_num', 'bank_acc_num_confirm'];

/** "Save as Draft": unvalidated employee forms, each visible only to the owner / employee who saved it. */
@Injectable()
export class EmployeeDraftService {
  constructor(
    @InjectModel(EmployeeDraftModel) private readonly drafts: typeof EmployeeDraftModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(auth: BusinessAuthUser, q: EmployeeDraftQueryDto) {
    return this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId, ...(q.employee_master_id && { employee_master_id: q.employee_master_id }) },
      order: [['updated_at', 'DESC']],
    });
  }

  async get(auth: BusinessAuthUser, id: string) {
    const draft = await this.drafts.findOne({ where: { business_id: auth.businessId, id, created_by: auth.actorId } });

    if (!draft) throw new NotFoundException({ message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } });

    return draft;
  }

  async create(auth: BusinessAuthUser, dto: SaveEmployeeDraftDto) {
    if (dto.employee_master_id) {
      const [employee] = await this.sequelize.query('SELECT 1 FROM mastercreations.employee_master WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, dto.employee_master_id],
        type: QueryTypes.SELECT,
      });

      if (!employee) throw new NotFoundException({ message: 'Employee not found', details: { code: 'EMPLOYEE_NOT_FOUND', field: 'employee_master_id' } });
    }

    // Keep the list short: the oldest drafts go first once a user has many.
    const old = await this.drafts.findAll({
      where: { business_id: auth.businessId, created_by: auth.actorId },
      attributes: ['id'],
      order: [['updated_at', 'DESC']],
      offset: MAX_DRAFTS_PER_USER - 1,
    });

    if (old.length) await this.drafts.destroy({ where: { business_id: auth.businessId, id: old.map((d) => d.id) } });

    const payload = this.clean(dto.payload);

    return this.drafts.create({
      business_id: auth.businessId,
      employee_master_id: dto.employee_master_id ?? null,
      draft_title: dto.draft_title ?? this.title(payload),
      payload,
      created_by: auth.actorId,
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateEmployeeDraftDto) {
    const draft = await this.get(auth, id);
    const payload = this.clean(dto.payload);

    return draft.update({ payload, draft_title: dto.draft_title ?? this.title(payload) ?? draft.draft_title, updated_by: auth.actorId });
  }

  async remove(auth: BusinessAuthUser, id: string): Promise<void> {
    await (await this.get(auth, id)).destroy();
  }

  private clean(payload: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(payload).filter(([key]) => !SECRET_KEYS.includes(key)));
  }

  private title(payload: Record<string, unknown>): string | null {
    const name = [payload.first_name, payload.last_name].filter((v): v is string => typeof v === 'string' && !!v.trim()).join(' ').trim();

    return name ? name.slice(0, 120) : null;
  }
}
