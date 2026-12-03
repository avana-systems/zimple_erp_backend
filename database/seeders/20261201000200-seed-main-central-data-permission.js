'use strict';

/**
 * main.central_data_permission — starter catalogue. Codes follow <module>.<resource>.<action>
 * (drawio example "sales.invoice.void"). Each phase adds codes for its own modules.
 */
const PERMISSIONS = [
  ['settings.business.view', 'settings', 'view', 'View business profile and settings'],
  ['settings.business.edit', 'settings', 'edit', 'Edit business profile and settings'],
  ['settings.subscription.view', 'settings', 'view', 'View subscription plan and usage'],
  ['settings.subscription.manage', 'settings', 'manage', 'Change or cancel the subscription'],
  ['mastercreations.employee.view', 'mastercreations', 'view', 'View employees'],
  ['mastercreations.employee.manage', 'mastercreations', 'manage', 'Create and edit employees'],
  ['mastercreations.employee.sensitive.view', 'mastercreations', 'view', 'View restricted employee personal and salary data'],
  ['mastercreations.role.view', 'mastercreations', 'view', 'View roles and permissions'],
  ['mastercreations.role.manage', 'mastercreations', 'manage', 'Create, edit and assign roles'],
  ['mastercreations.location.view', 'mastercreations', 'view', 'View locations (branches) and location types'],
  ['mastercreations.location.manage', 'mastercreations', 'manage', 'Manage locations (branches), stock locations and counters'],
  ['mastercreations.location_type.manage', 'mastercreations', 'manage', 'Manage location types'],
  ['accounts.legal_entity.view', 'accounts', 'view', 'View legal entities and GST registrations'],
  ['accounts.legal_entity.manage', 'accounts', 'manage', 'Manage legal entities and GST registrations'],
  ['accounts.financial_year.view', 'accounts', 'view', 'View financial years and periods'],
  ['accounts.financial_year.manage', 'accounts', 'manage', 'Manage financial years and period locks'],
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
