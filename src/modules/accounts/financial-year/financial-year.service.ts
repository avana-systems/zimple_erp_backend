import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { LegalEntityMasterService } from '../../mastercreations/legal-entity-master/legal-entity-master.service';
import { CreateFinancialYearDto, SetPeriodStatusDto } from './financial-year.dto';
import { FinancialPeriodStatus, FinancialYearWithPeriods } from './financial-year.interface';
import { FinancialPeriodModel, FinancialYearModel } from './financial-year.model';

/** 'YYYY-MM-DD' helpers in UTC so a server time zone can never shift a date. */
const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (s: string) => new Date(`${s}T00:00:00Z`);
const addMonths = (s: string, months: number) => {
  const d = utc(s);

  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate())));
};
const dayBefore = (s: string) => iso(new Date(utc(s).getTime() - 86_400_000));

/** 1 April of the Indian financial year containing today. */
function currentFyStart(today = new Date()): string {
  const year = today.getUTCMonth() >= 3 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;

  return `${year}-04-01`;
}

/** Financial Year & Opening Configuration (LOKA core.financial_year / financial_period). */
@Injectable()
export class FinancialYearService {
  constructor(
    @InjectModel(FinancialYearModel) private readonly yearModel: typeof FinancialYearModel,
    @InjectModel(FinancialPeriodModel) private readonly periodModel: typeof FinancialPeriodModel,
    private readonly entities: LegalEntityMasterService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, legalEntityId?: string): Promise<FinancialYearModel[]> {
    return this.yearModel.findAll({
      where: { business_id: businessId, ...(legalEntityId && { legal_entity_master_id: legalEntityId }) },
      order: [['start_date', 'DESC']],
    });
  }

  countForBusiness(businessId: string): Promise<number> {
    return this.yearModel.count({ where: { business_id: businessId } });
  }

  async get(businessId: string, id: string): Promise<FinancialYearWithPeriods> {
    const year = await this.findYear(businessId, id);
    const periods = await this.periodModel.findAll({ where: { business_id: businessId, financial_year_id: id }, order: [['period_no', 'ASC']] });

    return { ...year.toJSON(), periods: periods.map((p) => p.toJSON()) };
  }

  /** Creates a 12-month year for a legal entity and its 12 periods. Years of one entity may not overlap. */
  async create(auth: BusinessAuthUser, dto: CreateFinancialYearDto): Promise<FinancialYearWithPeriods> {
    const start = dto.start_date ?? currentFyStart();

    if (!start.endsWith('-01')) {
      throw new BadRequestException({ message: 'start_date must be the first day of a month', details: { code: 'FY_START_INVALID' } });
    }

    const end = dayBefore(addMonths(start, 12));
    const booksBegin = dto.books_begin_date ?? start;

    if (booksBegin < start || booksBegin > end) {
      throw new BadRequestException({ message: 'books_begin_date must fall inside the financial year', details: { code: 'BOOKS_BEGIN_OUTSIDE_FY' } });
    }

    const id = await this.sequelize.transaction(async (transaction) => {
      const entity = await this.entities.get(auth.businessId, dto.legal_entity_master_id, transaction);

      if (!entity.is_active) throw new BadRequestException({ message: 'Legal entity is inactive', details: { code: 'INACTIVE_REFERENCE' } });

      const overlapping = await this.yearModel.count({
        where: {
          business_id: auth.businessId,
          legal_entity_master_id: entity.id,
          start_date: { [Op.lte]: end },
          end_date: { [Op.gte]: start },
        },
        transaction,
      });

      if (overlapping) {
        throw new ConflictException({ message: 'Overlaps an existing financial year of this legal entity', details: { code: 'FY_OVERLAP' } });
      }

      const startYear = Number(start.slice(0, 4));
      const year = await this.yearModel.create(
        {
          business_id: auth.businessId,
          financial_year_code: await nextBusinessCode(
            this.sequelize, transaction, 'accounts.financial_year', 'financial_year_code', auth.businessId,
          ),
          legal_entity_master_id: entity.id,
          fy_label: start.slice(5, 7) === '01' ? String(startYear) : `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
          start_date: start,
          end_date: end,
          books_begin_date: booksBegin,
          created_by: auth.actorId,
        },
        { transaction },
      );

      await this.periodModel.bulkCreate(
        Array.from({ length: 12 }, (_, i) => ({
          business_id: auth.businessId,
          financial_year_id: year.id,
          period_no: i + 1,
          start_date: addMonths(start, i),
          end_date: dayBefore(addMonths(start, i + 1)),
        })),
        { transaction },
      );

      return year.id;
    });

    return this.get(auth.businessId, id);
  }

  /** open ↔ soft_closed → locked. A locked period can only be reopened by the owner. */
  async setPeriodStatus(auth: BusinessAuthUser, yearId: string, periodNo: number, dto: SetPeriodStatusDto) {
    await this.findYear(auth.businessId, yearId);

    const period = await this.periodModel.findOne({
      where: { business_id: auth.businessId, financial_year_id: yearId, period_no: periodNo },
    });

    if (!period) throw new NotFoundException({ message: 'Period not found', details: { code: 'PERIOD_NOT_FOUND' } });

    if (period.status === FinancialPeriodStatus.Locked && dto.status !== FinancialPeriodStatus.Locked && auth.principal !== 'owner') {
      throw new ForbiddenException({ message: 'Only the owner can reopen a locked period', details: { code: 'PERIOD_LOCKED' } });
    }

    const locking = dto.status === FinancialPeriodStatus.Locked;

    return period.update({
      status: dto.status,
      locked_by: locking ? auth.actorId : null,
      locked_at: locking ? new Date() : null,
    });
  }

  private async findYear(businessId: string, id: string): Promise<FinancialYearModel> {
    const year = await this.yearModel.findOne({ where: { business_id: businessId, id } });

    if (!year) throw new NotFoundException({ message: 'Financial year not found', details: { code: 'FY_NOT_FOUND' } });

    return year;
  }
}
