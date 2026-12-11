'use strict';

/** main.central_data_permission — the LokaERP Dashboard (sales, purchase, stock, receivables / payables, GST KPIs). */
const PERMISSIONS = [['mis.dashboard.view', 'mis', 'view', 'View the business dashboard (KPIs, location ledger, stock and expiry alerts, sales feed)']];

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
