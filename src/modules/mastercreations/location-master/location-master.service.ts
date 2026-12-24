import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { parseGstin } from '../../../common/utils/gst.util';
import { toE164 } from '../../../common/utils/phone.util';
import { ExternalLookupService } from '../../external-lookup/external-lookup.service';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { BusinessSubscriptionService } from '../business-subscription/business-subscription.service';
import { GstRegistrationService } from '../gst-registration/gst-registration.service';
import { LegalEntityMasterService } from '../legal-entity-master/legal-entity-master.service';
import { locationTag } from '../location-type/location-type.interface';
import { LocationTypeService } from '../location-type/location-type.service';
import { CreateLocationMasterDto, LocationQueryDto, UpdateLocationMasterDto } from './location-master.dto';
import { BranchGstinCheck, BranchListRow, BranchSummary, ILocationMaster } from './location-master.interface';
import { LocationMasterModel } from './location-master.model';

const bad = (message: string, code: string, field?: string) => new BadRequestException({ message, details: { code, ...(field && { field }) } });

/** Columns of the branch list / detail: the location with its type, state, GSTIN and legal entity. */
const BRANCH_SELECT = `
  SELECT l.id, l.location_master_code, l.location_name, l.location_type_id, l.legal_entity_master_id, l.gst_registration_id,
         l.email, l.phone, l.whatsapp, l.address, l.city, l.pin, l.district, l.state_code, l.country, l.negative_stock_policy,
         l.is_active, l.version, l.created_at, l.updated_at, l.created_by, l.updated_by,
         t.location_type_name, t.is_sale_permitted, t.is_purchase_permitted, t.is_stock_permitted, t.is_production_permitted, t.employee_limit,
         s.state_name, g.gstin, g.is_active AS gstin_is_active, g.einvoice_enabled, g.ewaybill_enabled,
         e.legal_name, e.trade_name, e.pan
    FROM mastercreations.location_master l
    JOIN mastercreations.location_type t ON t.business_id = l.business_id AND t.id = l.location_type_id
    JOIN mastercreations.legal_entity_master e ON e.business_id = l.business_id AND e.id = l.legal_entity_master_id
    LEFT JOIN main.central_data_state s ON s.state_code = l.state_code
    LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id`;

type BranchSqlRow = Omit<BranchListRow, 'location_tag' | 'state_label' | 'is_whatsapp_same' | 'list_subtitle' | 'permissions' | 'legal_entity'> & {
  is_sale_permitted: boolean;
  is_purchase_permitted: boolean;
  is_stock_permitted: boolean;
  is_production_permitted: boolean;
  employee_limit: number | null;
  legal_name: string;
  trade_name: string | null;
  pan: string | null;
};

/** Branch Creation & Edit (client LocationMaster): stores, warehouses, offices, factories of a business. */
@Injectable()
export class LocationMasterService implements OnModuleInit {
  constructor(
    @InjectModel(LocationMasterModel) private readonly locationModel: typeof LocationMasterModel,
    private readonly types: LocationTypeService,
    private readonly entities: LegalEntityMasterService,
    private readonly gst: GstRegistrationService,
    private readonly states: CentralDataStateService,
    private readonly subscriptions: BusinessSubscriptionService,
    private readonly externalLookups: ExternalLookupService,
    private readonly sequelize: Sequelize,
  ) {}

  /** Plan limit `locations` counts active locations. */
  onModuleInit() {
    this.subscriptions.registerUsageCounter('locations', (businessId, transaction) =>
      this.locationModel.count({ where: { business_id: businessId, is_active: true }, transaction }),
    );
  }

  // ---------- reading ----------

  /** Branch list ("Filter branches…"): each branch with type, badge (HQ / WH / POS / MFG), state, GSTIN and entity. */
  async list(businessId: string, q: LocationQueryDto = {}): Promise<BranchListRow[]> {
    const bind: unknown[] = [businessId];
    const where = ['l.business_id = $1'];

    if (q.location_type_id) where.push(`l.location_type_id = $${bind.push(q.location_type_id)}`);
    if (q.is_active !== undefined) where.push(`l.is_active = $${bind.push(q.is_active)}`);
    if (q.search) {
      const n = bind.push(`%${q.search.trim()}%`);
      const code = bind.push(q.search.trim());

      where.push(
        `(l.location_name ILIKE $${n} OR l.city ILIKE $${n} OR l.district ILIKE $${n} OR l.pin ILIKE $${n} ` +
          `OR g.gstin ILIKE $${n} OR t.location_type_name ILIKE $${n} OR l.location_master_code::text = $${code})`,
      );
    }

    const rows = await this.sequelize.query<BranchSqlRow>(`${BRANCH_SELECT} WHERE ${where.join(' AND ')} ORDER BY l.location_master_code`, {
      bind,
      type: QueryTypes.SELECT,
    });
    const branches = rows.map((r) => this.toBranch(r));

    return q.location_tag ? branches.filter((b) => b.location_tag === q.location_tag) : branches;
  }

  /** "4 active branches": counts by status and badge, with the plan's location limit. */
  async summary(businessId: string): Promise<BranchSummary> {
    const [branches, sub] = await Promise.all([this.list(businessId), this.subscriptions.getLive(businessId).catch(() => null)]);
    const active = branches.filter((b) => b.is_active);
    const byTag: BranchSummary['by_tag'] = { HQ: 0, MFG: 0, POS: 0, WH: 0, OFC: 0 };

    for (const b of active) byTag[b.location_tag] += 1;

    const limit = sub?.plan.max_locations ?? null;

    return {
      total: branches.length,
      active: active.length,
      inactive: branches.length - active.length,
      by_tag: byTag,
      plan_limit: limit,
      can_add: limit === null || active.length < limit,
    };
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<LocationMasterModel> {
    const location = await this.locationModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!location) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });

    return location;
  }

  /** "Edit Branch": the branch with type, permissions, state name, GSTIN, legal entity / PAN, staff count and author names. */
  async getDetail(businessId: string, id: string) {
    const [row] = await this.sequelize.query<BranchSqlRow>(`${BRANCH_SELECT} WHERE l.business_id = $1 AND l.id = $2`, {
      bind: [businessId, id],
      type: QueryTypes.SELECT,
    });

    if (!row) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });

    const [[staff], names] = await Promise.all([
      this.sequelize.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM mastercreations.employee_master WHERE business_id = $1 AND location_master_id = $2 AND status <> 'exited'`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.actorNames(businessId, [row.created_by, row.updated_by]),
    ]);

    return {
      ...this.toBranch(row),
      employee_count: staff?.n ?? 0,
      employee_limit: row.employee_limit,
      created_by_name: names.get(row.created_by ?? '') ?? null,
      updated_by_name: names.get(row.updated_by ?? row.created_by ?? '') ?? null,
    };
  }

  countActive(businessId: string): Promise<number> {
    return this.locationModel.count({ where: { business_id: businessId, is_active: true } });
  }

  /**
   * "Verify GSTIN": format + check digit, state, PAN, the legal entity with that PAN, the business's registration
   * for it (and which branches bill under it), and the GST portal answer when a provider is connected.
   */
  async checkGstin(businessId: string, raw: string): Promise<BranchGstinCheck> {
    const parsed = parseGstin(raw);

    if (!parsed) throw bad('Invalid GSTIN (format or check digit)', 'GSTIN_INVALID', 'gstin');

    const select = <T extends object>(sql: string, bind: unknown[]) => this.sequelize.query<T>(sql, { bind, type: QueryTypes.SELECT });
    const [state, [entity], [registration], portal] = await Promise.all([
      this.states.findByCode(parsed.stateCode),
      select<{ id: string; legal_name: string; pan: string | null }>(
        `SELECT id, legal_name, pan FROM mastercreations.legal_entity_master WHERE business_id = $1 AND pan = $2 AND is_active`,
        [businessId, parsed.pan],
      ),
      select<{ id: string; legal_entity_master_id: string; is_active: boolean; einvoice_enabled: boolean; ewaybill_enabled: boolean }>(
        `SELECT id, legal_entity_master_id, is_active, einvoice_enabled, ewaybill_enabled FROM mastercreations.gst_registration
          WHERE business_id = $1 AND gstin = $2`,
        [businessId, parsed.gstin],
      ),
      this.externalLookups.taxpayer(parsed.gstin),
    ]);
    const usedBy = registration
      ? await select<{ id: string; location_master_code: number; location_name: string }>(
          `SELECT id, location_master_code, location_name FROM mastercreations.location_master
            WHERE business_id = $1 AND gst_registration_id = $2 ORDER BY location_master_code`,
          [businessId, registration.id],
        )
      : [];

    return {
      gstin: parsed.gstin,
      valid: true,
      state_code: parsed.stateCode,
      state_name: state?.state_name ?? null,
      pan: parsed.pan,
      legal_entity: entity ?? null,
      gst_registration: registration ?? null,
      used_by_locations: usedBy,
      portal_configured: portal.configured,
      provider: portal.provider,
      portal_details: portal.details,
      is_active_taxpayer: portal.details?.status ? portal.details.status.toLowerCase() === 'active' : null,
    };
  }

  // ---------- writing ----------

  create(auth: BusinessAuthUser, dto: CreateLocationMasterDto): Promise<LocationMasterModel> {
    return this.sequelize.transaction((transaction) => this.createInTransaction(auth, dto, transaction));
  }

  /** Same as create, inside the caller's transaction (used by Business Registration). */
  async createInTransaction(auth: BusinessAuthUser, dto: CreateLocationMasterDto, transaction: Transaction): Promise<LocationMasterModel> {
    await this.subscriptions.assertWithinLimit(auth.businessId, 'locations', 1, transaction);

    const type = await this.types.get(auth.businessId, dto.location_type_id, transaction);

    if (!type.is_active) throw this.inactive('Location type', 'location_type_id');

    const entity = await this.resolveEntity(auth.businessId, dto, transaction);

    await this.assertNameFree(auth.businessId, dto.location_name, null, transaction);

    const contact = this.resolveContact(dto, null);
    const tax = await this.resolveTax(auth, entity, dto, null, transaction);

    return this.locationModel.create(
      {
        ...this.columns(dto),
        ...contact,
        ...tax,
        location_name: dto.location_name,
        location_type_id: dto.location_type_id,
        legal_entity_master_id: entity.id,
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
        throw this.inactive('Location type', 'location_type_id');
      }
      if (dto.location_name !== undefined) await this.assertNameFree(auth.businessId, dto.location_name, id, transaction);
      // Reactivating a branch uses up a plan slot again.
      if (dto.is_active === true && !location.is_active) await this.subscriptions.assertWithinLimit(auth.businessId, 'locations', 1, transaction);

      const entity = await this.entities.get(auth.businessId, location.legal_entity_master_id, transaction);
      const taxTouched = dto.gstin !== undefined || dto.gst_registration_id !== undefined || dto.state_code !== undefined || dto.pan !== undefined;
      const tax = taxTouched ? await this.resolveTax(auth, entity, dto, location, transaction) : {};

      return location.update(
        { ...this.columns(dto), ...this.resolveContact(dto, location), ...tax, ...(dto.is_active !== undefined && { is_active: dto.is_active }), updated_by: auth.actorId },
        { transaction },
      );
    });
  }

  // ---------- rules ----------

  /** Plain columns of the DTO (the rest is resolved below). */
  private columns(dto: Partial<CreateLocationMasterDto>): Partial<ILocationMaster> {
    const { location_name, location_type_id, email, address, city, pin, district, country, negative_stock_policy } = dto;
    const out: Partial<ILocationMaster> = { location_name, location_type_id, email, address, city, pin, district, country, negative_stock_policy };

    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Partial<ILocationMaster>;
  }

  /** Phones → E.164; WhatsApp copies the phone when "Same as phone" (also when it already did and the phone changes). */
  private resolveContact(dto: Partial<CreateLocationMasterDto>, current: LocationMasterModel | null): Pick<Partial<ILocationMaster>, 'phone' | 'whatsapp'> {
    const out: Pick<Partial<ILocationMaster>, 'phone' | 'whatsapp'> = {};
    const norm = (value: string, field: 'phone' | 'whatsapp') => {
      if (!value.trim()) return null;

      const e164 = toE164(value);

      if (!e164) throw bad(`Invalid ${field === 'phone' ? 'phone' : 'WhatsApp'} number`, 'PHONE_INVALID', field);

      return e164;
    };

    if (dto.phone !== undefined) out.phone = norm(dto.phone, 'phone');

    const phone = out.phone !== undefined ? out.phone : (current?.phone ?? null);
    const wasSame = !!current?.phone && current.phone === current.whatsapp;
    const same = dto.is_whatsapp_same ?? (dto.whatsapp === undefined && wasSame && out.phone !== undefined);

    if (same) out.whatsapp = phone;
    else if (dto.whatsapp !== undefined) out.whatsapp = norm(dto.whatsapp, 'whatsapp');

    return out;
  }

  /** Legal entity of a new branch: the one given, else the one whose PAN the GSTIN carries, else the only active one. */
  private async resolveEntity(businessId: string, dto: CreateLocationMasterDto, transaction: Transaction) {
    if (dto.legal_entity_master_id) {
      const entity = await this.entities.get(businessId, dto.legal_entity_master_id, transaction);

      if (!entity.is_active) throw this.inactive('Legal entity', 'legal_entity_master_id');

      return entity;
    }

    const all = (await this.entities.list(businessId)).filter((e) => e.is_active);
    const pan = (dto.gstin && parseGstin(dto.gstin)?.pan) || dto.pan;
    const byPan = pan ? all.find((e) => e.pan === pan) : undefined;

    if (byPan) return byPan;
    if (all.length === 1) return all[0];

    throw bad(
      all.length ? 'Choose the legal entity: the business has several' : 'The business has no active legal entity',
      'LEGAL_ENTITY_REQUIRED',
      'legal_entity_master_id',
    );
  }

  /**
   * Section 4: the GST registration the branch bills under and its state. A GSTIN the business already has is
   * reused; a new one is registered under the branch's legal entity (PAN must match; one GSTIN per entity per state).
   */
  private async resolveTax(
    auth: BusinessAuthUser,
    entity: { id: string; pan: string | null },
    dto: Partial<CreateLocationMasterDto>,
    current: LocationMasterModel | null,
    transaction: Transaction,
  ): Promise<Pick<ILocationMaster, 'gst_registration_id' | 'state_code'>> {
    let registrationId: string | null | undefined = dto.gst_registration_id;

    if (dto.gstin !== undefined && dto.gst_registration_id !== undefined) {
      throw bad('Send gstin or gst_registration_id, not both', 'GSTIN_AMBIGUOUS', 'gstin');
    }

    if (dto.pan && entity.pan && dto.pan !== entity.pan) {
      throw bad(`PAN differs from the legal entity's PAN (${entity.pan})`, 'PAN_ENTITY_MISMATCH', 'pan');
    }

    if (dto.gstin === '') {
      registrationId = null;
    } else if (dto.gstin) {
      const parsed = parseGstin(dto.gstin);

      if (!parsed) throw bad('Invalid GSTIN (format or check digit)', 'GSTIN_INVALID', 'gstin');
      if (dto.pan && dto.pan !== parsed.pan) throw bad('PAN differs from the PAN inside the GSTIN', 'PAN_GSTIN_MISMATCH', 'pan');

      const [existing] = await this.sequelize.query<{ id: string; legal_entity_master_id: string }>(
        'SELECT id, legal_entity_master_id FROM mastercreations.gst_registration WHERE business_id = $1 AND gstin = $2',
        { bind: [auth.businessId, parsed.gstin], type: QueryTypes.SELECT, transaction },
      );

      if (existing) {
        if (existing.legal_entity_master_id !== entity.id) {
          throw bad('This GSTIN is registered under another legal entity of the business', 'GSTIN_ENTITY_MISMATCH', 'gstin');
        }

        registrationId = existing.id;
      } else {
        const [taken] = await this.sequelize.query<{ gstin: string }>(
          `SELECT gstin FROM mastercreations.gst_registration WHERE business_id = $1 AND legal_entity_master_id = $2 AND state_code = $3`,
          { bind: [auth.businessId, entity.id, parsed.stateCode], type: QueryTypes.SELECT, transaction },
        );

        if (taken) {
          throw new ConflictException({
            message: `The legal entity already has GSTIN ${taken.gstin} in this state`,
            details: { code: 'GSTIN_STATE_TAKEN', field: 'gstin', existing_gstin: taken.gstin },
          });
        }

        const registration = await this.gst.createInTransaction(auth, entity.id, { gstin: parsed.gstin, effective_from: await this.today(auth.businessId, transaction) }, transaction);

        registrationId = registration.id;
      }
    }

    const finalRegistrationId = registrationId !== undefined ? registrationId : (current?.gst_registration_id ?? null);
    // Dropping the GSTIN keeps the branch's state unless a new one is sent.
    const stateCode = await this.resolveState(auth.businessId, entity.id, finalRegistrationId ?? undefined, dto.state_code ?? current?.state_code, transaction, dto.state_code !== undefined);

    return { gst_registration_id: finalRegistrationId, state_code: stateCode };
  }

  /** A location billing under a GSTIN must be in that GSTIN's state and legal entity. */
  private async resolveState(
    businessId: string,
    legalEntityId: string,
    gstRegistrationId: string | undefined,
    stateCode: string | undefined,
    transaction: Transaction,
    stateGiven = true,
  ): Promise<string> {
    if (gstRegistrationId) {
      const gst = await this.gst.get(businessId, gstRegistrationId, transaction);

      if (gst.legal_entity_master_id !== legalEntityId) throw bad('GSTIN belongs to another legal entity', 'GSTIN_ENTITY_MISMATCH', 'gstin');
      if (!gst.is_active) throw this.inactive('GST registration', 'gstin');
      if (stateGiven && stateCode && stateCode !== gst.state_code) throw bad("Location state differs from the GSTIN's state", 'GSTIN_STATE_MISMATCH', 'state_code');

      return gst.state_code;
    }

    if (!stateCode) throw bad('state_code is required without a GSTIN', 'STATE_REQUIRED', 'state_code');

    await this.states.assertExists(stateCode, transaction);

    return stateCode;
  }

  /** Branch names are unique per business, ignoring case (the DB constraint is case-sensitive). */
  private async assertNameFree(businessId: string, name: string, exceptId: string | null, transaction: Transaction) {
    const [other] = await this.sequelize.query<{ id: string; location_name: string }>(
      `SELECT id, location_name FROM mastercreations.location_master
        WHERE business_id = $1 AND lower(location_name) = lower($2) AND ($3::uuid IS NULL OR id <> $3::uuid)`,
      { bind: [businessId, name.trim(), exceptId], type: QueryTypes.SELECT, transaction },
    );

    if (other) {
      throw new ConflictException({
        message: `A branch named "${other.location_name}" already exists`,
        details: { code: 'LOCATION_NAME_TAKEN', field: 'location_name', existing_id: other.id },
      });
    }
  }

  private toBranch(r: BranchSqlRow): BranchListRow {
    const tag = locationTag(r);
    const { is_sale_permitted, is_purchase_permitted, is_stock_permitted, is_production_permitted, employee_limit: _limit, legal_name, trade_name, pan, ...rest } = r;

    return {
      ...rest,
      location_tag: tag,
      list_subtitle: [r.location_type_name, r.pin].filter(Boolean).join(' • '),
      state_label: r.state_name ? `${r.state_name} (${r.state_code})` : r.state_code,
      is_whatsapp_same: !!r.phone && r.phone === r.whatsapp,
      permissions: { sale: is_sale_permitted, purchase: is_purchase_permitted, stock: is_stock_permitted, production: is_production_permitted },
      legal_entity: { id: r.legal_entity_master_id, legal_name, trade_name, pan },
    };
  }

  private async today(businessId: string, transaction: Transaction): Promise<string> {
    const [row] = await this.sequelize.query<{ today: string }>(
      `SELECT to_char((now() AT TIME ZONE time_zone)::date, 'YYYY-MM-DD') AS today FROM mastercreations.business_master WHERE id = $1`,
      { bind: [businessId], type: QueryTypes.SELECT, transaction },
    );

    return row.today;
  }

  /** Names of owners / employees by id (created_by / updated_by hold either). */
  private async actorNames(businessId: string, ids: (string | null)[]): Promise<Map<string, string>> {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];

    if (!wanted.length) return new Map();

    const rows = await this.sequelize.query<{ id: string; name: string }>(
      `SELECT id, trim(first_name || ' ' || coalesce(last_name, '')) AS name FROM mastercreations.owner_master WHERE id = ANY($2::uuid[])
       UNION ALL
       SELECT id, trim(first_name || ' ' || coalesce(last_name, '')) FROM mastercreations.employee_master WHERE business_id = $1 AND id = ANY($2::uuid[])`,
      { bind: [businessId, wanted], type: QueryTypes.SELECT },
    );

    return new Map(rows.map((r) => [r.id, r.name]));
  }

  private inactive(what: string, field: string) {
    return new BadRequestException({ message: `${what} is inactive`, details: { code: 'INACTIVE_REFERENCE', field } });
  }
}
