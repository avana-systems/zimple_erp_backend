'use strict';

/**
 * main.central_data_permission — Purchase & Inventory permission codes (accounts masters, inventorymgmt, purchasemgmt).
 * A separate file so databases that already ran the first permission seeder receive these codes too.
 */
const PERMISSIONS = [
  ['accounts.accounts_master.view', 'accounts', 'view', 'View ledger accounts and suppliers'],
  ['accounts.accounts_master.manage', 'accounts', 'manage', 'Create and edit ledger accounts and suppliers'],
  ['inventorymgmt.item.view', 'inventorymgmt', 'view', 'View items and item masters'],
  ['inventorymgmt.item.manage', 'inventorymgmt', 'manage', 'Create and edit items and item masters'],
  ['inventorymgmt.stock.view', 'inventorymgmt', 'view', 'View stock, lots and the stock ledger'],
  ['inventorymgmt.opening_stock.manage', 'inventorymgmt', 'manage', 'Enter and post opening stock'],
  ['inventorymgmt.stock_adjustment.manage', 'inventorymgmt', 'manage', 'Post and cancel stock adjustments'],
  ['inventorymgmt.stock_take.manage', 'inventorymgmt', 'manage', 'Run and post physical stock taking'],
  ['inventorymgmt.price_tag.print', 'inventorymgmt', 'print', 'Print price tags'],
  ['purchasemgmt.order.view', 'purchasemgmt', 'view', 'View purchase orders'],
  ['purchasemgmt.order.manage', 'purchasemgmt', 'manage', 'Create, post and cancel purchase orders'],
  ['purchasemgmt.challan.view', 'purchasemgmt', 'view', 'View purchase challans (goods received)'],
  ['purchasemgmt.challan.manage', 'purchasemgmt', 'manage', 'Create, post and cancel purchase challans'],
  ['purchasemgmt.invoice.view', 'purchasemgmt', 'view', 'View purchase invoices'],
  ['purchasemgmt.invoice.manage', 'purchasemgmt', 'manage', 'Create, post and cancel purchase invoices'],
  ['purchasemgmt.return.view', 'purchasemgmt', 'view', 'View purchase returns'],
  ['purchasemgmt.return.manage', 'purchasemgmt', 'manage', 'Create, post and cancel purchase returns'],
];

module.exports = {
  async up(queryInterface) {
    const values = PERMISSIONS.map((_, i) => `($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`).join(',');

    await queryInterface.sequelize.query(
      `INSERT INTO main.central_data_permission (permission_code, permission_module, permission_action, permission_description)
       VALUES ${values}
       ON CONFLICT (permission_code) DO UPDATE SET permission_module = EXCLUDED.permission_module,
         permission_action = EXCLUDED.permission_action, permission_description = EXCLUDED.permission_description;`,
      { bind: PERMISSIONS.flat() },
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM main.central_data_permission WHERE permission_code = ANY($1)
         AND permission_code NOT IN (SELECT permission_code FROM mastercreations.role_permission);`,
      { bind: [PERMISSIONS.map((p) => p[0])] },
    );
  },
};
