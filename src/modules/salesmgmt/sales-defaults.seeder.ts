import { Injectable, OnModuleInit } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { BusinessSeedRegistry } from '../../common/business-seed/business-seed.registry';

/**
 * Copies payment modes, sales types and return reasons from central data and creates the sales settings row.
 * Idempotent (skips what already exists), so it also backfills businesses registered earlier.
 */
@Injectable()
export class SalesDefaultsSeeder implements OnModuleInit {
  constructor(
    private readonly registry: BusinessSeedRegistry,
    private readonly sequelize: Sequelize,
  ) {}

  onModuleInit() {
    this.registry.register('sales masters', async (businessId, actorId, transaction) => {
      const copies = [
        `INSERT INTO accounts.mode_of_payment (business_id, mop_code, mop_name, mop_type, mop_commission_rate, created_by)
         SELECT $1, mop_code, mop_name, mop_type, mop_commission_rate, $2 FROM main.central_data_mode_of_payment c
          WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM accounts.mode_of_payment x WHERE x.business_id = $1 AND (x.mop_code = c.mop_code OR x.mop_name = c.mop_name))`,
        `INSERT INTO salesmgmt.sales_type (business_id, sales_type_code, sales_type_name, sales_type_symbol, purpose, created_by)
         SELECT $1, sales_type_code, sales_type_name, sales_type_symbol, purpose, $2 FROM main.central_data_sales_type c
          WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM salesmgmt.sales_type x WHERE x.business_id = $1 AND (x.sales_type_code = c.sales_type_code OR x.sales_type_name = c.sales_type_name))`,
        `INSERT INTO salesmgmt.sales_return_type (business_id, sales_return_type_code, sales_return_type_name, sales_return_type_symbol, purpose, restock_default, created_by)
         SELECT $1, sales_return_type_code, sales_return_type_name, sales_return_type_symbol, purpose, restock_default, $2 FROM main.central_data_sales_return_type c
          WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM salesmgmt.sales_return_type x WHERE x.business_id = $1
                                              AND (x.sales_return_type_code = c.sales_return_type_code OR x.sales_return_type_name = c.sales_return_type_name))`,
        `INSERT INTO salesmgmt.sales_setting (business_id, created_by) VALUES ($1, $2) ON CONFLICT (business_id) DO NOTHING`,
      ];

      for (const sql of copies) await this.sequelize.query(sql, { bind: [businessId, actorId], transaction });
    });
  }
}
