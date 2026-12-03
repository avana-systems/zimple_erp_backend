import { Injectable, OnModuleInit } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { BusinessSeedRegistry } from '../../common/business-seed/business-seed.registry';

/** Copies item units, item types, GST slabs and stock adjustment types from central data into a new business. */
@Injectable()
export class InventoryDefaultsSeeder implements OnModuleInit {
  constructor(
    private readonly registry: BusinessSeedRegistry,
    private readonly sequelize: Sequelize,
  ) {}

  onModuleInit() {
    this.registry.register('inventory masters', async (businessId, actorId, transaction) => {
      const copies = [
        `INSERT INTO inventorymgmt.item_unit (business_id, item_unit_code, item_unit_name, item_unit_uqc_code, item_unit_quantity_type, item_unit_decimals, created_by)
         SELECT $1, item_unit_code, item_unit_name, item_unit_uqc_code, item_unit_quantity_type, item_unit_decimals, $2 FROM main.central_data_item_unit WHERE is_active`,
        `INSERT INTO inventorymgmt.item_type (business_id, item_type_code, item_type_name, item_type_symbol, is_stock_tracked, created_by)
         SELECT $1, item_type_code, item_type_name, item_type_symbol, is_stock_tracked, $2 FROM main.central_data_item_type WHERE is_active`,
        `INSERT INTO inventorymgmt.item_tax_master (business_id, item_tax_master_code, item_tax_name, item_tax_symbol, item_tax_rate, item_cess_rate, created_by)
         SELECT $1, item_tax_code, item_tax_name, item_tax_symbol, item_tax_rate, item_cess_rate, $2 FROM main.central_data_item_tax_master WHERE is_active`,
        `INSERT INTO inventorymgmt.stock_manipulation_type (business_id, stock_manipulation_type_code, stock_manipulation_type, stock_manipulation_operator, created_by)
         SELECT $1, stock_manipulation_code, stock_manipulation_type, stock_manipulation_operator, $2 FROM main.central_data_stock_manipulation_type WHERE is_active`,
      ];

      for (const sql of copies) await this.sequelize.query(sql, { bind: [businessId, actorId], transaction });
    });
  }
}
