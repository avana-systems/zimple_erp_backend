import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { parseGstin } from '../../../common/utils/gst.util';
import { toE164 } from '../../../common/utils/phone.util';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { AccountsMasterQueryDto, CreateAccountsMasterDto, CreateSupplierDto, UpdateAccountsMasterDto } from './accounts-master.dto';
import { IAccountsMaster, SUPPLIER_GROUP_KEY } from './accounts-master.interface';
import { AccountsMasterModel } from './accounts-master.model';

/** Ledger accounts and the Distributor / Supplier Master (accounts in Sundry Creditors). */
@Injectable()
export class AccountsMasterService {
  constructor(
    @InjectModel(AccountsMasterModel) private readonly accountModel: typeof AccountsMasterModel,
    private readonly states: CentralDataStateService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, query: AccountsMasterQueryDto): Promise<AccountsMasterModel[]> {
    const where: WhereOptions<IAccountsMaster> = { business_id: businessId };

    if (query.group_key) Object.assign(where, { accounts_group_id: await this.groupIdByKey(businessId, query.group_key) });
    if (query.accounts_group_id) Object.assign(where, { accounts_group_id: query.accounts_group_id });
    if (query.is_active !== undefined) Object.assign(where, { is_active: query.is_active });
    if (query.search) {
      const term = `%${query.search}%`;
      Object.assign(where, { [Op.or]: [{ acc_name: { [Op.iLike]: term } }, { acc_gstin: { [Op.iLike]: term } }, { acc_mob: { [Op.iLike]: term } }] });
    }

    return this.accountModel.findAll({ where, order: [['accounts_master_code', 'ASC']] });
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<AccountsMasterModel> {
    const account = await this.accountModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!account) throw new NotFoundException({ message: 'Account not found', details: { code: 'ACCOUNT_NOT_FOUND' } });

    return account;
  }

  /** An active supplier (account in Sundry Creditors) — used by purchase documents. */
  async getSupplier(businessId: string, id: string, transaction?: Transaction): Promise<AccountsMasterModel> {
    const account = await this.get(businessId, id, transaction);

    if (account.accounts_group_id !== (await this.groupIdByKey(businessId, SUPPLIER_GROUP_KEY, transaction))) {
      throw new BadRequestException({ message: 'Account is not a supplier (Sundry Creditors)', details: { code: 'NOT_A_SUPPLIER' } });
    }
    if (!account.is_active) throw new BadRequestException({ message: 'Supplier is inactive', details: { code: 'INACTIVE_REFERENCE' } });

    return account;
  }

  create(auth: BusinessAuthUser, dto: CreateAccountsMasterDto): Promise<AccountsMasterModel> {
    return this.sequelize.transaction((transaction) => this.createInTransaction(auth, dto, transaction));
  }

  /** Same as create, inside the caller's transaction (used for customer credit ledgers). */
  async createInTransaction(auth: BusinessAuthUser, dto: CreateAccountsMasterDto, transaction: Transaction): Promise<AccountsMasterModel> {
    return this.accountModel.create(
      {
        ...dto,
        ...(await this.normalise(dto)),
        business_id: auth.businessId,
        accounts_master_code: await nextBusinessCode(
          this.sequelize, transaction, 'accounts.accounts_master', 'accounts_master_code', auth.businessId,
        ),
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  async createSupplier(auth: BusinessAuthUser, dto: CreateSupplierDto): Promise<AccountsMasterModel> {
    return this.create(auth, { ...dto, accounts_group_id: await this.groupIdByKey(auth.businessId, SUPPLIER_GROUP_KEY) });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateAccountsMasterDto, transaction?: Transaction): Promise<AccountsMasterModel> {
    const account = await this.get(auth.businessId, id, transaction);

    return account.update({ ...dto, ...(await this.normalise(dto)), updated_by: auth.actorId }, { transaction });
  }

  /** Id of the account that already carries this GSTIN, if any (GSTINs are unique per business). */
  async findIdByGstin(businessId: string, gstin: string, transaction?: Transaction): Promise<string | null> {
    const row = await this.accountModel.findOne({ where: { business_id: businessId, acc_gstin: gstin }, attributes: ['id'], transaction });

    return row?.id ?? null;
  }

  async groupIdByKey(businessId: string, key: string, transaction?: Transaction): Promise<string> {
    const [row] = await this.sequelize.query<{ id: string }>(
      'SELECT id FROM accounts.accounts_group WHERE business_id = $1 AND acc_grp_key = $2',
      { bind: [businessId, key], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new NotFoundException({ message: `Account group "${key}" not found`, details: { code: 'ACCOUNT_GROUP_NOT_FOUND' } });

    return row.id;
  }

  /** GSTIN → state + PAN (must agree with any given); phones → E.164. */
  private async normalise(dto: Partial<CreateAccountsMasterDto>) {
    const out: Partial<IAccountsMaster> = {};

    if (dto.acc_gstin) {
      const parsed = parseGstin(dto.acc_gstin);

      if (!parsed) throw new BadRequestException({ message: 'Invalid GSTIN', details: { code: 'GSTIN_INVALID' } });
      if (dto.acc_state_code && dto.acc_state_code !== parsed.stateCode) {
        throw new BadRequestException({ message: "State differs from the GSTIN's state", details: { code: 'GSTIN_STATE_MISMATCH' } });
      }
      if (dto.acc_pan && dto.acc_pan !== parsed.pan) {
        throw new BadRequestException({ message: "PAN differs from the GSTIN's PAN", details: { code: 'GSTIN_PAN_MISMATCH' } });
      }

      Object.assign(out, { acc_gstin: parsed.gstin, acc_state_code: parsed.stateCode, acc_pan: parsed.pan });
    }

    const state = out.acc_state_code ?? dto.acc_state_code;

    if (state) await this.states.assertExists(state);

    if (dto.acc_mob !== undefined) {
      const e164 = dto.acc_mob ? toE164(dto.acc_mob) : null;

      if (dto.acc_mob && !e164) throw new BadRequestException({ message: 'Invalid mobile number', details: { code: 'PHONE_INVALID' } });

      out.acc_mob = e164;
    }

    return out;
  }
}
