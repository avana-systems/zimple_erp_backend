import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { PriceTagsPrintingService } from '../price-tags-printing/price-tags-printing.service';
import { CreateLabelTemplateDto, RenderLabelsDto, UpdateLabelTemplateDto } from './barcode-label-template.dto';
import { BarcodeLabelTemplateModel } from './barcode-label-template.model';

/** Barcode label designer (SRD 5.13): label layouts; rendering logs the print run and returns layout + label data. */
@Injectable()
export class BarcodeLabelTemplateService {
  constructor(
    @InjectModel(BarcodeLabelTemplateModel) private readonly templates: typeof BarcodeLabelTemplateModel,
    private readonly tags: PriceTagsPrintingService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string) {
    return this.templates.findAll({ where: { business_id: businessId }, order: [['is_default', 'DESC'], ['template_name', 'ASC']] });
  }

  async get(businessId: string, id: string) {
    const row = await this.templates.findOne({ where: { business_id: businessId, id } });

    if (!row) throw new NotFoundException({ message: 'Label template not found', details: { code: 'LABEL_TEMPLATE_NOT_FOUND' } });

    return row;
  }

  create(auth: BusinessAuthUser, dto: CreateLabelTemplateDto) {
    const { elements, ...fields } = dto;

    return this.sequelize.transaction(async (transaction) => {
      if (dto.is_default) await this.templates.update({ is_default: false }, { where: { business_id: auth.businessId }, transaction });

      return this.templates.create(
        {
          ...fields,
          layout: { elements } as unknown as Record<string, unknown>,
          business_id: auth.businessId,
          barcode_label_template_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.barcode_label_template', 'barcode_label_template_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      );
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateLabelTemplateDto) {
    const row = await this.get(auth.businessId, id);
    const { elements, ...fields } = dto;

    return this.sequelize.transaction(async (transaction) => {
      if (dto.is_default) await this.templates.update({ is_default: false }, { where: { business_id: auth.businessId }, transaction });

      return row.update({ ...fields, ...(elements ? { layout: { elements } as unknown as Record<string, unknown> } : {}), updated_by: auth.actorId }, { transaction });
    });
  }

  /** Label data for the printer in the template's layout (SRD 5.14 barcode printing). */
  async render(auth: BusinessAuthUser, id: string, dto: RenderLabelsDto) {
    const template = await this.get(auth.businessId, id);
    const printed = await this.tags.print(auth, dto);

    return { template, ...printed };
  }
}
