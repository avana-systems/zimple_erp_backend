import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { BusinessSubscriptionService } from '../business-subscription/business-subscription.service';
import { CreateLegalEntityMasterDto, UpdateLegalEntityMasterDto } from './legal-entity-master.dto';
import { LegalEntityMasterModel } from './legal-entity-master.model';

@Injectable()
export class LegalEntityMasterService implements OnModuleInit {
  constructor(
    @InjectModel(LegalEntityMasterModel) private readonly entityModel: typeof LegalEntityMasterModel,
    private readonly subscriptions: BusinessSubscriptionService,
    private readonly sequelize: Sequelize,
  ) {}

  /** Plan limit `legal_entities` counts active legal entities. */
  onModuleInit() {
    this.subscriptions.registerUsageCounter('legal_entities', (businessId, transaction) =>
      this.entityModel.count({ where: { business_id: businessId, is_active: true }, transaction }),
    );
  }

  list(businessId: string): Promise<LegalEntityMasterModel[]> {
    return this.entityModel.findAll({ where: { business_id: businessId }, order: [['legal_entity_master_code', 'ASC']] });
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<LegalEntityMasterModel> {
    const entity = await this.entityModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!entity) throw new NotFoundException({ message: 'Legal entity not found', details: { code: 'LEGAL_ENTITY_NOT_FOUND' } });

    return entity;
  }

  countActive(businessId: string): Promise<number> {
    return this.entityModel.count({ where: { business_id: businessId, is_active: true } });
  }

  create(auth: BusinessAuthUser, dto: CreateLegalEntityMasterDto): Promise<LegalEntityMasterModel> {
    return this.sequelize.transaction((transaction) => this.createInTransaction(auth, dto, transaction));
  }

  /** Same as create, inside the caller's transaction (used by Business Registration). */
  async createInTransaction(
    auth: BusinessAuthUser,
    dto: CreateLegalEntityMasterDto,
    transaction: Transaction,
  ): Promise<LegalEntityMasterModel> {
    await this.subscriptions.assertWithinLimit(auth.businessId, 'legal_entities', 1, transaction);

    return this.entityModel.create(
      {
        ...dto,
        business_id: auth.businessId,
        legal_entity_master_code: await nextBusinessCode(
          this.sequelize, transaction, 'mastercreations.legal_entity_master', 'legal_entity_master_code', auth.businessId,
        ),
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateLegalEntityMasterDto): Promise<LegalEntityMasterModel> {
    const entity = await this.get(auth.businessId, id);

    return entity.update({ ...dto, updated_by: auth.actorId });
  }
}
