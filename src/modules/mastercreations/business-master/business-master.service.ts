import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser, OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { BusinessSeedRegistry } from '../../../common/business-seed/business-seed.registry';
import { toE164 } from '../../../common/utils/phone.util';
import { FinancialYearService } from '../../accounts/financial-year/financial-year.service';
import { CentralDataPlanService } from '../../main/central-data-plan/central-data-plan.service';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { BusinessSubscriptionService } from '../business-subscription/business-subscription.service';
import { EmployeeMasterService } from '../employee-master/employee-master.service';
import { GstRegistrationService } from '../gst-registration/gst-registration.service';
import { LegalEntityMasterService } from '../legal-entity-master/legal-entity-master.service';
import { LocationMasterService } from '../location-master/location-master.service';
import { LocationTypeService } from '../location-type/location-type.service';
import { OwnerStatus } from '../owner-master/owner-master.interface';
import { OwnerMasterService } from '../owner-master/owner-master.service';
import { TokenPair } from '../owner-session/owner-session.interface';
import { OwnerSessionService } from '../owner-session/owner-session.service';
import { RegisterBusinessDto, UpdateBusinessProfileDto } from './business-master.dto';
import { BusinessRegistrationResult, BusinessStatus, SetupStatus, SetupStep } from './business-master.interface';
import { BusinessMasterModel } from './business-master.model';

@Injectable()
export class BusinessMasterService {
  constructor(
    @InjectModel(BusinessMasterModel) private readonly businessModel: typeof BusinessMasterModel,
    private readonly owners: OwnerMasterService,
    private readonly plans: CentralDataPlanService,
    private readonly states: CentralDataStateService,
    private readonly subscriptions: BusinessSubscriptionService,
    private readonly sessions: OwnerSessionService,
    private readonly locationTypes: LocationTypeService,
    private readonly legalEntities: LegalEntityMasterService,
    private readonly gstRegistrations: GstRegistrationService,
    private readonly locations: LocationMasterService,
    private readonly financialYears: FinancialYearService,
    private readonly employees: EmployeeMasterService,
    private readonly seeds: BusinessSeedRegistry,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------- registration & switching (owner) ----------

  /**
   * Business Registration: creates the business owned by the caller, copies the starter location
   * types, starts a trial on the chosen plan and re-binds the session — all in one transaction.
   */
  async register(auth: OwnerAuthUser, dto: RegisterBusinessDto): Promise<BusinessRegistrationResult> {
    const owner = await this.owners.findById(auth.ownerId);

    if (!owner || owner.status !== OwnerStatus.Active) {
      throw new ForbiddenException({ message: 'Verify your account before registering a business', details: { code: 'ACCOUNT_NOT_VERIFIED' } });
    }

    const plan = await this.plans.getActiveByCode(dto.plan_code);

    return this.sequelize.transaction(async (transaction) => {
      const business = await this.businessModel.create(
        {
          owner_id: owner.id,
          business_name: dto.business_name.trim(),
          status: BusinessStatus.Onboarding,
          currency_code: dto.currency_code?.toUpperCase() ?? 'INR',
          time_zone: dto.time_zone ?? 'Asia/Kolkata',
        },
        { transaction },
      );

      await this.locationTypes.seedDefaults(business.id, owner.id, transaction);
      // Account groups, item units/types, GST slabs, adjustment types (registered by their modules).
      await this.seeds.seedAll(business.id, owner.id, transaction);

      const subscription = await this.subscriptions.startTrial(business.id, plan, dto.billing_cycle ?? 'monthly', transaction);
      const tokens = await this.sessions.bindBusiness(auth.sessionId, business.id, transaction);

      return {
        business,
        subscription: { status: subscription.status, plan_code: plan.plan_code, trial_ends_at: subscription.trial_ends_at },
        tokens,
      };
    });
  }

  /** Businesses the owner can open (not closed) — drives the business picker after login. */
  listForOwner(ownerId: string): Promise<BusinessMasterModel[]> {
    return this.businessModel.findAll({
      where: { owner_id: ownerId, status: { [Op.ne]: BusinessStatus.Closed } },
      order: [['business_master_code', 'ASC']],
    });
  }

  async getOwned(ownerId: string, businessId: string): Promise<BusinessMasterModel> {
    const business = await this.businessModel.findOne({
      where: { id: businessId, owner_id: ownerId, status: { [Op.ne]: BusinessStatus.Closed } },
    });

    if (!business) throw new NotFoundException({ message: 'Business not found', details: { code: 'BUSINESS_NOT_FOUND' } });

    return business;
  }

  /** Re-binds the current session to another business the owner owns. */
  async switch(auth: OwnerAuthUser, businessId: string): Promise<TokenPair> {
    const business = await this.getOwned(auth.ownerId, businessId);

    return this.sessions.bindBusiness(auth.sessionId, business.id);
  }

  // ---------- lookups ----------

  findByCode(code: number): Promise<BusinessMasterModel | null> {
    return this.businessModel.findOne({ where: { business_master_code: code } });
  }

  async getById(id: string): Promise<BusinessMasterModel> {
    const business = await this.businessModel.findByPk(id);

    if (!business) throw new NotFoundException({ message: 'Business not found', details: { code: 'BUSINESS_NOT_FOUND' } });

    return business;
  }

  // ---------- Initial Company Setup Wizard ----------

  /** Step 1 of the wizard (and later the Settings › Company page). */
  async updateProfile(auth: BusinessAuthUser, dto: UpdateBusinessProfileDto): Promise<BusinessMasterModel> {
    const business = await this.getById(auth.businessId);

    if (dto.state_code) await this.states.assertExists(dto.state_code);

    const phones: Partial<Record<'mobile' | 'whatsapp', string | null>> = {};

    for (const key of ['mobile', 'whatsapp'] as const) {
      if (dto[key] === undefined) continue;

      const e164 = dto[key] ? toE164(dto[key] as string) : null;

      if (dto[key] && !e164) throw new BadRequestException({ message: `Invalid ${key} number`, details: { code: 'PHONE_INVALID', field: key } });

      phones[key] = e164;
    }

    return business.update({ ...dto, ...phones });
  }

  /** Which wizard steps are done; required ones must be done before setup can be completed. */
  async setupStatus(businessId: string): Promise<SetupStatus> {
    const business = await this.getById(businessId);
    const [entities, gstins, locations, years, employees] = await Promise.all([
      this.legalEntities.countActive(businessId),
      this.gstRegistrations.countActive(businessId),
      this.locations.countActive(businessId),
      this.financialYears.countForBusiness(businessId),
      this.employees.countActive(businessId),
    ]);

    const profileDone = !!(
      (business.email || business.mobile) &&
      business.address1 &&
      business.city &&
      business.pin &&
      business.state_code
    );

    const steps: SetupStep[] = [
      { key: 'business_profile', title: 'Business profile: contact, address, state', required: true, done: profileDone },
      { key: 'legal_entity', title: 'Legal entity (company, PAN)', required: true, done: entities > 0, count: entities },
      { key: 'gst_registration', title: 'GST registration (skip if unregistered)', required: false, done: gstins > 0, count: gstins },
      { key: 'location', title: 'First location (store, warehouse or office)', required: true, done: locations > 0, count: locations },
      { key: 'financial_year', title: 'Financial year and books-begin date', required: true, done: years > 0, count: years },
      { key: 'employees', title: 'Employees and their roles', required: false, done: employees > 0, count: employees },
    ];

    return {
      business_status: business.status,
      setup_completed_at: business.setup_completed_at,
      can_complete: business.status === BusinessStatus.Onboarding && steps.every((s) => !s.required || s.done),
      steps,
    };
  }

  /** Finishes the wizard: onboarding → active (owner only). */
  async completeSetup(auth: OwnerAuthUser & BusinessAuthUser): Promise<SetupStatus> {
    const status = await this.setupStatus(auth.businessId);

    if (status.business_status !== BusinessStatus.Onboarding) {
      throw new ConflictException({ message: 'Setup is already complete', details: { code: 'SETUP_ALREADY_COMPLETE' } });
    }

    const missing = status.steps.filter((s) => s.required && !s.done).map((s) => s.key);

    if (missing.length) {
      throw new BadRequestException({ message: 'Finish the required setup steps first', details: { code: 'SETUP_INCOMPLETE', missing } });
    }

    await this.businessModel.update(
      { status: BusinessStatus.Active, setup_completed_at: new Date() },
      { where: { id: auth.businessId, owner_id: auth.ownerId } },
    );

    return this.setupStatus(auth.businessId);
  }
}
