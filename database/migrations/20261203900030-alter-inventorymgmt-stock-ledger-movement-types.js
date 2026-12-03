'use strict';

/** inventorymgmt.stock_ledger — movement types for sales, transfers, production, vouchers and quarantine. */
const table = { schema: 'inventorymgmt', tableName: 'stock_ledger' };
const NAME = 'stock_ledger_movement_type_check';
const BEFORE = ['opening', 'purchase_receipt', 'purchase_return', 'adjustment_in', 'adjustment_out', 'stock_take_in', 'stock_take_out', 'reversal'];
const AFTER = [
  ...BEFORE,
  'challan_return',
  'sale',
  'sales_return',
  'delivery_out',
  'transfer_out',
  'transfer_in',
  'production_in',
  'production_out',
  'consumption',
  'wastage',
  'theft',
  'material_issue',
  'material_receipt',
  'quarantine_out',
  'quarantine_in',
];

const replace = async (queryInterface, values) =>
  queryInterface.sequelize.transaction(async (transaction) => {
    await queryInterface.removeConstraint(table, NAME, { transaction });
    await queryInterface.addConstraint(table, { type: 'check', name: NAME, fields: ['movement_type'], where: { movement_type: values }, transaction });
  });

module.exports = {
  async up(queryInterface) {
    await replace(queryInterface, AFTER);
  },

  async down(queryInterface) {
    await replace(queryInterface, BEFORE);
  },
};
