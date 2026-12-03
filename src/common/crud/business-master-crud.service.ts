import { NotFoundException } from '@nestjs/common';
import { Op, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../auth/auth-user.interface';
import { nextBusinessCode } from '../utils/business-code.util';

export interface MasterListQuery {
  search?: string;
  is_active?: boolean;
}

/**
 * Shared list / get / create / update for simple per-business masters
 * (PK (business_id, id), a running `<table>_code`, a name column, is_active).
 * Bad references and duplicate names surface as 400 / 409 through the database constraints.
 */
export abstract class BusinessMasterCrudService {
  /** 'schema.table' for nextBusinessCode. */
  protected abstract readonly table: `${string}.${string}`;
  protected abstract readonly codeColumn: string;
  protected abstract readonly nameColumn: string;
  /** e.g. 'Item unit' — used in the 404 message. */
  protected abstract readonly label: string;

  protected constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    protected readonly model: any,
    protected readonly sequelize: Sequelize,
  ) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  list(businessId: string, query: MasterListQuery = {}, extraWhere: WhereOptions = {}): Promise<any[]> {
    return this.model.findAll({
      where: {
        business_id: businessId,
        ...extraWhere,
        ...(query.is_active !== undefined && { is_active: query.is_active }),
        ...(query.search && { [this.nameColumn]: { [Op.iLike]: `%${query.search}%` } }),
      },
      order: [[this.codeColumn, 'ASC']],
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async get(businessId: string, id: string, transaction?: Transaction): Promise<any> {
    const row = await this.model.findOne({ where: { business_id: businessId, id }, transaction });

    if (!row) {
      throw new NotFoundException({
        message: `${this.label} not found`,
        details: { code: `${this.label.toUpperCase().replace(/[^A-Z]+/g, '_')}_NOT_FOUND` },
      });
    }

    return row;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  create(auth: BusinessAuthUser, dto: object): Promise<any> {
    return this.sequelize.transaction(async (transaction) =>
      this.model.create(
        {
          ...dto,
          business_id: auth.businessId,
          [this.codeColumn]: await nextBusinessCode(this.sequelize, transaction, this.table, this.codeColumn, auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      ),
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async update(auth: BusinessAuthUser, id: string, dto: object): Promise<any> {
    const row = await this.get(auth.businessId, id);

    return row.update({ ...dto, updated_by: auth.actorId });
  }
}
