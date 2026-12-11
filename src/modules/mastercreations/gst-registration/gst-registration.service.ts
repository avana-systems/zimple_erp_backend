import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { parseGstin } from '../../../common/utils/gst.util';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { LegalEntityMasterService } from '../legal-entity-master/legal-entity-master.service';
import { CreateGstRegistrationDto, UpdateGstRegistrationDto } from './gst-registration.dto';
import { GstRegistrationModel } from './gst-registration.model';

@Injectable()
export class GstRegistrationService {
  constructor(
    @InjectModel(GstRegistrationModel) private readonly gstModel: typeof GstRegistrationModel,
    private readonly entities: LegalEntityMasterService,
    private readonly states: CentralDataStateService,
    private readonly sequelize: Sequelize,
  ) {}

  async listForEntity(businessId: string, legalEntityId: string): Promise<GstRegistrationModel[]> {
    await this.entities.get(businessId, legalEntityId);

    return this.gstModel.findAll({
      where: { business_id: businessId, legal_entity_master_id: legalEntityId },
      order: [['gst_registration_code', 'ASC']],
    });
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<GstRegistrationModel> {
    const gst = await this.gstModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!gst) throw new NotFoundException({ message: 'GST registration not found', details: { code: 'GST_REGISTRATION_NOT_FOUND' } });

    return gst;
  }

  countActive(businessId: string): Promise<number> {
    return this.gstModel.count({ where: { business_id: businessId, is_active: true } });
  }

  /**
   * Validates the GSTIN (format + check digit), takes the state from its first two digits and checks
   * its embedded PAN against the legal entity's PAN (or fills the PAN in when the entity has none).
   */
  create(auth: BusinessAuthUser, legalEntityId: string, dto: CreateGstRegistrationDto): Promise<GstRegistrationModel> {
    return this.sequelize.transaction((transaction) => this.createInTransaction(auth, legalEntityId, dto, transaction));
  }

  /** Same as create, inside the caller's transaction (used by Business Registration). */
  async createInTransaction(
    auth: BusinessAuthUser,
    legalEntityId: string,
    dto: CreateGstRegistrationDto,
    transaction: Transaction,
  ): Promise<GstRegistrationModel> {
    const parsed = parseGstin(dto.gstin);

    if (!parsed) throw new BadRequestException({ message: 'Invalid GSTIN', details: { code: 'GSTIN_INVALID' } });

    await this.states.assertExists(parsed.stateCode, transaction);

    const entity = await this.entities.get(auth.businessId, legalEntityId, transaction);

    if (entity.pan && entity.pan !== parsed.pan) {
      throw new BadRequestException({ message: 'GSTIN does not belong to this legal entity (PAN differs)', details: { code: 'GSTIN_PAN_MISMATCH' } });
    }

    if (!entity.pan) await entity.update({ pan: parsed.pan, updated_by: auth.actorId }, { transaction });

    return this.gstModel.create(
      {
        business_id: auth.businessId,
        legal_entity_master_id: entity.id,
        gst_registration_code: await nextBusinessCode(
          this.sequelize, transaction, 'mastercreations.gst_registration', 'gst_registration_code', auth.businessId,
        ),
        gstin: parsed.gstin,
        state_code: parsed.stateCode,
        registration_type: dto.registration_type ?? 'regular',
        einvoice_enabled: dto.einvoice_enabled ?? false,
        ewaybill_enabled: dto.ewaybill_enabled ?? false,
        effective_from: dto.effective_from,
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateGstRegistrationDto): Promise<GstRegistrationModel> {
    const gst = await this.get(auth.businessId, id);

    if (dto.effective_to && dto.effective_to < gst.effective_from) {
      throw new BadRequestException({ message: 'effective_to is before effective_from', details: { code: 'DATE_RANGE_INVALID' } });
    }

    return gst.update({ ...dto, ...(dto.effective_to && { is_active: false }), updated_by: auth.actorId });
  }
}
