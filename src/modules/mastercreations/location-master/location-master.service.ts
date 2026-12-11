import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { BusinessSubscriptionService } from '../business-subscription/business-subscription.service';
import { GstRegistrationService } from '../gst-registration/gst-registration.service';
import { LegalEntityMasterService } from '../legal-entity-master/legal-entity-master.service';
import { LocationTypeService } from '../location-type/location-type.service';
import { CreateLocationMasterDto, UpdateLocationMasterDto } from './location-master.dto';
import { LocationMasterModel } from './location-master.model';

@Injectable()
export class LocationMasterService implements OnModuleInit {
  constructor(
    @InjectModel(LocationMasterModel) private readonly locationModel: typeof LocationMasterModel,
    private readonly types: LocationTypeService,
    private readonly entities: LegalEntityMasterService,
    private readonly gst: GstRegistrationService,
    private readonly states: CentralDataStateService,
    private readonly subscriptions: BusinessSubscriptionService,
    private readonly sequelize: Sequelize,
  ) {}

  /** Plan limit `locations` counts active locations. */
  onModuleInit() {
    this.subscriptions.registerUsageCounter('locations', (businessId, transaction) =>
      this.locationModel.count({ where: { business_id: businessId, is_active: true }, transaction }),
    );
  }

  list(businessId: string): Promise<LocationMasterModel[]> {
    return this.locationModel.findAll({ where: { business_id: businessId }, order: [['location_master_code', 'ASC']] });
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<LocationMasterModel> {
    const location = await this.locationModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!location) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });

    return location;
  }

  countActive(businessId: string): Promise<number> {
    return this.locationModel.count({ where: { business_id: businessId, is_active: true } });
  }

  create(auth: BusinessAuthUser, dto: CreateLocationMasterDto): Promise<LocationMasterModel> {
    return this.sequelize.transaction((transaction) => this.createInTransaction(auth, dto, transaction));
  }

  /** Same as create, inside the caller's transaction (used by Business Registration). */
  async createInTransaction(auth: BusinessAuthUser, dto: CreateLocationMasterDto, transaction: Transaction): Promise<LocationMasterModel> {
    await this.subscriptions.assertWithinLimit(auth.businessId, 'locations', 1, transaction);

    const type = await this.types.get(auth.businessId, dto.location_type_id, transaction);
    const entity = await this.entities.get(auth.businessId, dto.legal_entity_master_id, transaction);

    if (!type.is_active) throw this.inactive('Location type');
    if (!entity.is_active) throw this.inactive('Legal entity');

    const stateCode = await this.resolveState(auth.businessId, entity.id, dto.gst_registration_id, dto.state_code, transaction);

    return this.locationModel.create(
      {
        ...dto,
        state_code: stateCode,
        business_id: auth.businessId,
        location_master_code: await nextBusinessCode(
          this.sequelize, transaction, 'mastercreations.location_master', 'location_master_code', auth.businessId,
        ),
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateLocationMasterDto): Promise<LocationMasterModel> {
    return this.sequelize.transaction(async (transaction) => {
      const location = await this.get(auth.businessId, id, transaction);

      if (dto.location_type_id && !(await this.types.get(auth.businessId, dto.location_type_id, transaction)).is_active) {
        throw this.inactive('Location type');
      }

      const stateCode =
        dto.gst_registration_id !== undefined || dto.state_code !== undefined
          ? await this.resolveState(
              auth.businessId,
              location.legal_entity_master_id,
              dto.gst_registration_id ?? location.gst_registration_id ?? undefined,
              dto.state_code ?? location.state_code,
              transaction,
            )
          : location.state_code;

      return location.update({ ...dto, state_code: stateCode, updated_by: auth.actorId }, { transaction });
    });
  }

  /** A location billing under a GSTIN must be in that GSTIN's state and legal entity. */
  private async resolveState(
    businessId: string,
    legalEntityId: string,
    gstRegistrationId: string | undefined,
    stateCode: string | undefined,
    transaction: Transaction,
  ): Promise<string> {
    if (gstRegistrationId) {
      const gst = await this.gst.get(businessId, gstRegistrationId, transaction);

      if (gst.legal_entity_master_id !== legalEntityId) {
        throw new BadRequestException({ message: 'GSTIN belongs to another legal entity', details: { code: 'GSTIN_ENTITY_MISMATCH' } });
      }
      if (!gst.is_active) throw this.inactive('GST registration');
      if (stateCode && stateCode !== gst.state_code) {
        throw new BadRequestException({ message: "Location state differs from the GSTIN's state", details: { code: 'GSTIN_STATE_MISMATCH' } });
      }

      return gst.state_code;
    }

    if (!stateCode) throw new BadRequestException({ message: 'state_code is required without a GSTIN', details: { code: 'STATE_REQUIRED' } });

    await this.states.assertExists(stateCode, transaction);

    return stateCode;
  }

  private inactive(what: string) {
    return new BadRequestException({ message: `${what} is inactive`, details: { code: 'INACTIVE_REFERENCE' } });
  }
}
