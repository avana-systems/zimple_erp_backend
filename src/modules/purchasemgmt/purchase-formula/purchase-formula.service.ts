import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { CreatePurchaseFormulaDto, PreviewFormulaDto, UpdatePurchaseFormulaDto } from './purchase-formula.dto';
import { PurchaseFormulaModel } from './purchase-formula.model';
import { findFormula, priceWithFormula } from './purchase-formula.util';

/** Purchase formulas (SRD 4.11). Receipts without a sale rate are priced by the most specific active formula. */
@Injectable()
export class PurchaseFormulaService {
  constructor(
    @InjectModel(PurchaseFormulaModel) private readonly formulas: typeof PurchaseFormulaModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string) {
    return this.formulas.findAll({ where: { business_id: businessId }, order: [['priority', 'DESC'], ['purchase_formula_code', 'ASC']] });
  }

  async get(businessId: string, id: string) {
    const row = await this.formulas.findOne({ where: { business_id: businessId, id } });

    if (!row) throw new NotFoundException({ message: 'Purchase formula not found', details: { code: 'PURCHASE_FORMULA_NOT_FOUND' } });

    return row;
  }

  create(auth: BusinessAuthUser, dto: CreatePurchaseFormulaDto) {
    this.assertTarget(dto);

    return this.sequelize.transaction(async (transaction) =>
      this.formulas.create(
        {
          ...dto,
          business_id: auth.businessId,
          purchase_formula_code: await nextBusinessCode(this.sequelize, transaction, 'purchasemgmt.purchase_formula', 'purchase_formula_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      ),
    );
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdatePurchaseFormulaDto) {
    const row = await this.get(auth.businessId, id);

    this.assertTarget({ ...row.toJSON(), ...dto } as CreatePurchaseFormulaDto);

    return row.update({ ...dto, updated_by: auth.actorId });
  }

  /** Which formula an item gets and the resulting prices. */
  async preview(businessId: string, dto: PreviewFormulaDto) {
    const rule = await findFormula(this.sequelize, businessId, dto.item_master_id);

    if (!rule) return { formula: null, price: null };

    return { formula: rule, price: priceWithFormula(rule, { purchase_rate: dto.purchase_rate, landed_cost: dto.landed_cost ?? dto.purchase_rate, mrp: dto.mrp ?? null }) };
  }

  private assertTarget(dto: Partial<CreatePurchaseFormulaDto>) {
    if ((dto.applies_to_type ?? 'all') !== 'all' && !dto.applies_to_id) {
      throw new BadRequestException({ message: 'applies_to_id is required unless applies_to_type is all', details: { code: 'FORMULA_TARGET_REQUIRED' } });
    }
    if (dto.basis === 'mrp' && dto.sale_rate_operation === 'markup_pct') {
      throw new BadRequestException({ message: 'Use markdown_pct with basis = mrp', details: { code: 'FORMULA_INVALID' } });
    }
  }
}
