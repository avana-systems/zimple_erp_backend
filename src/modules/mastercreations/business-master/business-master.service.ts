import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser, OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { BusinessSeedRegistry } from '../../../common/business-seed/business-seed.registry';
import { parseGstin } from '../../../common/utils/gst.util';
import { toE164 } from '../../../common/utils/phone.util';
import { ExternalLookupService } from '../../external-lookup/external-lookup.service';
import { FinancialYearService } from '../../accounts/financial-year/financial-year.service';
import { CentralDataPlanService } from '../../main/central-data-plan/central-data-plan.service';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { BusinessSubscriptionService } from '../business-subscription/business-subscription.service';
import { EmployeeMasterService } from '../employee-master/employee-master.service';
import { GstRegistrationService } from '../gst-registration/gst-registration.service';
import { CONSTITUTIONS_OF_BUSINESS } from '../legal-entity-master/legal-entity-master.interface';
import { LegalEntityMasterService } from '../legal-entity-master/legal-entity-master.service';
import { LocationMasterService } from '../location-master/location-master.service';
import { LocationTypeService } from '../location-type/location-type.service';
import { OwnerStatus } from '../owner-master/owner-master.interface';
import { OwnerMasterService } from '../owner-master/owner-master.service';
import { TokenPair } from '../owner-session/owner-session.interface';
import { OwnerSessionService } from '../owner-session/owner-session.service';
import { RegisterBusinessDto, UpdateBusinessProfileDto } from './business-master.dto';
import {
  BusinessRegistrationResult,
  BusinessStatus,
  GstinLookupResult,
  INDUSTRY_CATEGORIES,
  POS_COUNTER_RANGES,
  PRIMARY_LOCATION_NAME,
  PRIMARY_LOCATION_TYPE_NAME,
  SetupStatus,
  SetupStep,
} from './business-master.interface';
import { BusinessMasterModel } from './business-master.model';

/** Today's date (YYYY-MM-DD) in the business's time zone. */
const todayIn = (timeZone: string): string => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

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
    private readonly externalLookups: ExternalLookupService,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------- registration & switching (owner) ----------

  /**
   * Business Registration (Business Details screen), all in one transaction:
   * business → per-business defaults → plan trial → legal entity → GST registration (if any)
   * → "Primary Office" location at the registered address → session re-bound to the business.
   */
  async register(auth: OwnerAuthUser, dto: RegisterBusinessDto): Promise<BusinessRegistrationResult> {
    const owner = await this.owners.findById(auth.ownerId);

    if (!owner || owner.status !== OwnerStatus.Active) {
      throw new ForbiddenException({ message: 'Verify your account before registering a business', details: { code: 'ACCOUNT_NOT_VERIFIED' } });
    }

    const gst = dto.has_gstin === false ? null : this.checkGstin(dto);

    await this.states.assertExists(dto.state_code);

    const plan = await this.plans.getActiveByCode(dto.plan_code);
    const timeZone = dto.time_zone ?? 'Asia/Kolkata';

    return this.sequelize.transaction(async (transaction) => {
      const business = await this.businessModel.create(
        {
          owner_id: owner.id,
          business_name: dto.business_name,
          status: BusinessStatus.Onboarding,
          currency_code: dto.currency_code?.toUpperCase() ?? 'INR',
          time_zone: timeZone,
          email: owner.email,
          mobile: owner.mobile,
          whatsapp: owner.whatsapp,
          address1: dto.address1,
          address2: dto.address2 || null,
          city: dto.city,
          district: dto.city,
          pin: dto.pin,
          state_code: dto.state_code,
          industry_category: dto.industry_category,
          pos_counter_range: dto.pos_counter_range,
        },
        { transaction },
      );

      await this.locationTypes.seedDefaults(business.id, owner.id, transaction);
      // Account groups, item units/types, GST slabs, adjustment types (registered by their modules).
      await this.seeds.seedAll(business.id, owner.id, transaction);

      const subscription = await this.subscriptions.startTrial(business.id, plan, dto.billing_cycle ?? 'monthly', transaction);
      const asBusiness: BusinessAuthUser = { ...auth, businessId: business.id };

      const legalEntity = await this.legalEntities.createInTransaction(
        asBusiness,
        {
          legal_name: dto.business_name,
          trade_name: dto.business_name,
          pan: dto.pan,
          constitution_of_business: dto.constitution_of_business,
        },
        transaction,
      );

      const gstRegistration = gst
        ? await this.gstRegistrations.createInTransaction(
            asBusiness,
            legalEntity.id,
            {
              gstin: gst.gstin,
              registration_type: dto.gst_registration_type ?? 'regular',
              einvoice_enabled: dto.einvoice_ewaybill_enabled ?? false,
              ewaybill_enabled: dto.einvoice_ewaybill_enabled ?? false,
              effective_from: todayIn(timeZone),
            },
            transaction,
          )
        : null;

      const officeType = await this.locationTypes.findByName(business.id, PRIMARY_LOCATION_TYPE_NAME, transaction);

      if (!officeType) {
        throw new InternalServerErrorException(`Location type "${PRIMARY_LOCATION_TYPE_NAME}" is missing from central data`);
      }

      const primaryLocation = await this.locations.createInTransaction(
        asBusiness,
        {
          location_name: PRIMARY_LOCATION_NAME,
          location_type_id: officeType.id,
          legal_entity_master_id: legalEntity.id,
          gst_registration_id: gstRegistration?.id,
          state_code: dto.state_code,
          email: owner.email ?? undefined,
          phone: owner.mobile ?? undefined,
          whatsapp: owner.whatsapp ?? undefined,
          address: [dto.address1, dto.address2].filter(Boolean).join(', '),
          city: dto.city,
          district: dto.city,
          pin: dto.pin,
        },
        transaction,
      );

      await owner.update({ business_registration_draft: null }, { transaction });

      const tokens = await this.sessions.bindBusiness(auth.sessionId, business.id, transaction);

      return {
        business,
        legal_entity: legalEntity,
        gst_registration: gstRegistration,
        primary_location: primaryLocation,
        subscription: { status: subscription.status, plan_code: plan.plan_code, trial_ends_at: subscription.trial_ends_at },
        tokens,
      };
    });
  }

  /** GSTIN must be valid (format + check digit) and agree with the PAN and state entered on the form. */
  private checkGstin(dto: RegisterBusinessDto): NonNullable<ReturnType<typeof parseGstin>> {
    const gst = parseGstin(dto.gstin ?? '');

    if (!gst) throw new BadRequestException({ message: 'Invalid GSTIN (check digit)', details: { code: 'GSTIN_INVALID', field: 'gstin' } });

    if (gst.pan !== dto.pan) {
      throw new BadRequestException({ message: 'PAN must match GSTIN characters 3–12', details: { code: 'GSTIN_PAN_MISMATCH', field: 'pan' } });
    }

    if (gst.stateCode !== dto.state_code) {
      throw new BadRequestException({
        message: "State must match the GSTIN's state code",
        details: { code: 'GSTIN_STATE_MISMATCH', field: 'state_code', expected: gst.stateCode },
      });
    }

    return gst;
  }

  /** "Auto-fetch from GST Portal": validates the GSTIN and returns what it encodes (state, PAN). */
  async lookupGstin(raw: string): Promise<GstinLookupResult> {
    const gst = parseGstin(raw);

    if (!gst) throw new BadRequestException({ message: 'Invalid GSTIN', details: { code: 'GSTIN_INVALID', field: 'gstin' } });

    const [state, portal] = await Promise.all([this.states.findByCode(gst.stateCode), this.externalLookups.taxpayer(gst.gstin)]);

    return {
      gstin: gst.gstin,
      valid: true,
      state_code: gst.stateCode,
      state_name: state?.state_name ?? null,
      pan: gst.pan,
      portal_configured: portal.configured,
      portal_details: portal.details,
    };
  }

  /** Dropdown values for the Business Details screen. */
  registrationOptions() {
    return {
      constitutions_of_business: CONSTITUTIONS_OF_BUSINESS,
      industry_categories: INDUSTRY_CATEGORIES,
      pos_counter_ranges: POS_COUNTER_RANGES,
      gst_registration_types: [
        { value: 'regular', label: 'Regular' },
        { value: 'composition', label: 'Composition Scheme' },
      ],
    };
  }

  // ---------- "Save as Draft" (Business Details) ----------

  async getRegistrationDraft(ownerId: string): Promise<{ draft: Record<string, unknown> | null }> {
    const owner = await this.owners.getById(ownerId);

    return { draft: owner.business_registration_draft };
  }

  async saveRegistrationDraft(ownerId: string, draft: Record<string, unknown>): Promise<{ draft: Record<string, unknown> }> {
    const owner = await this.owners.getById(ownerId);

    await owner.update({ business_registration_draft: draft });

    return { draft };
  }

  async clearRegistrationDraft(ownerId: string): Promise<void> {
    const owner = await this.owners.getById(ownerId);

    await owner.update({ business_registration_draft: null });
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
