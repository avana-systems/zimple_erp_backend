'use strict';

/**
 * Backfill for businesses registered before per-business defaults existed: copies natures of group, account groups,
 * item units, item types, GST slabs, stock adjustment types, payment modes, sales types, return reasons and the sales
 * settings row from central data. Idempotent — only rows a business does not have yet are inserted.
 * (New businesses get the same rows at registration through BusinessSeedRegistry.)
 */
const STATEMENTS = [
  `INSERT INTO accounts.nature_of_group (business_id, nog_code, nog_name, nog_symbol, nog_operator)
   SELECT b.id, c.nog_code, c.nog_name, c.nog_symbol, c.nog_operator
     FROM mastercreations.business_master b CROSS JOIN main.central_data_nature_of_group c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM accounts.nature_of_group x WHERE x.business_id = b.id AND x.nog_code = c.nog_code)`,
  `INSERT INTO accounts.accounts_group (business_id, acc_grp_code, acc_grp_name, acc_grp_key, nature_of_group_id, is_system)
   SELECT b.id, g.acc_grp_code, g.acc_grp_name, g.acc_grp_key, n.id, true
     FROM mastercreations.business_master b
     CROSS JOIN main.central_data_accounts_group g
     JOIN accounts.nature_of_group n ON n.business_id = b.id AND n.nog_code = g.nog_code
    WHERE g.is_active AND NOT EXISTS (SELECT 1 FROM accounts.accounts_group x
                                       WHERE x.business_id = b.id AND (x.acc_grp_key = g.acc_grp_key OR x.acc_grp_code = g.acc_grp_code OR x.acc_grp_name = g.acc_grp_name))`,
  `INSERT INTO inventorymgmt.item_unit (business_id, item_unit_code, item_unit_name, item_unit_uqc_code, item_unit_quantity_type, item_unit_decimals)
   SELECT b.id, c.item_unit_code, c.item_unit_name, c.item_unit_uqc_code, c.item_unit_quantity_type, c.item_unit_decimals
     FROM mastercreations.business_master b CROSS JOIN main.central_data_item_unit c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM inventorymgmt.item_unit x WHERE x.business_id = b.id AND (x.item_unit_code = c.item_unit_code OR x.item_unit_name = c.item_unit_name))`,
  `INSERT INTO inventorymgmt.item_type (business_id, item_type_code, item_type_name, item_type_symbol, is_stock_tracked)
   SELECT b.id, c.item_type_code, c.item_type_name, c.item_type_symbol, c.is_stock_tracked
     FROM mastercreations.business_master b CROSS JOIN main.central_data_item_type c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM inventorymgmt.item_type x WHERE x.business_id = b.id AND (x.item_type_code = c.item_type_code OR x.item_type_name = c.item_type_name))`,
  `INSERT INTO inventorymgmt.item_tax_master (business_id, item_tax_master_code, item_tax_name, item_tax_symbol, item_tax_rate, item_cess_rate)
   SELECT b.id, c.item_tax_code, c.item_tax_name, c.item_tax_symbol, c.item_tax_rate, c.item_cess_rate
     FROM mastercreations.business_master b CROSS JOIN main.central_data_item_tax_master c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM inventorymgmt.item_tax_master x
                                       WHERE x.business_id = b.id AND (x.item_tax_master_code = c.item_tax_code OR x.item_tax_name = c.item_tax_name))`,
  `INSERT INTO inventorymgmt.stock_manipulation_type (business_id, stock_manipulation_type_code, stock_manipulation_type, stock_manipulation_operator)
   SELECT b.id, c.stock_manipulation_code, c.stock_manipulation_type, c.stock_manipulation_operator
     FROM mastercreations.business_master b CROSS JOIN main.central_data_stock_manipulation_type c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM inventorymgmt.stock_manipulation_type x
                                       WHERE x.business_id = b.id AND (x.stock_manipulation_type_code = c.stock_manipulation_code OR x.stock_manipulation_type = c.stock_manipulation_type))`,
  `INSERT INTO accounts.mode_of_payment (business_id, mop_code, mop_name, mop_type, mop_commission_rate)
   SELECT b.id, c.mop_code, c.mop_name, c.mop_type, c.mop_commission_rate
     FROM mastercreations.business_master b CROSS JOIN main.central_data_mode_of_payment c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM accounts.mode_of_payment x WHERE x.business_id = b.id AND (x.mop_code = c.mop_code OR x.mop_name = c.mop_name))`,
  `INSERT INTO salesmgmt.sales_type (business_id, sales_type_code, sales_type_name, sales_type_symbol, purpose)
   SELECT b.id, c.sales_type_code, c.sales_type_name, c.sales_type_symbol, c.purpose
     FROM mastercreations.business_master b CROSS JOIN main.central_data_sales_type c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM salesmgmt.sales_type x WHERE x.business_id = b.id AND (x.sales_type_code = c.sales_type_code OR x.sales_type_name = c.sales_type_name))`,
  `INSERT INTO salesmgmt.sales_return_type (business_id, sales_return_type_code, sales_return_type_name, sales_return_type_symbol, purpose, restock_default)
   SELECT b.id, c.sales_return_type_code, c.sales_return_type_name, c.sales_return_type_symbol, c.purpose, c.restock_default
     FROM mastercreations.business_master b CROSS JOIN main.central_data_sales_return_type c
    WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM salesmgmt.sales_return_type x
                                       WHERE x.business_id = b.id AND (x.sales_return_type_code = c.sales_return_type_code OR x.sales_return_type_name = c.sales_return_type_name))`,
  `INSERT INTO salesmgmt.sales_setting (business_id) SELECT b.id FROM mastercreations.business_master b ON CONFLICT (business_id) DO NOTHING`,
];

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const sql of STATEMENTS) await queryInterface.sequelize.query(sql, { transaction });
    });
  },

  // Copied defaults may already be referenced by documents; nothing is removed on undo.
  async down() {},
};
