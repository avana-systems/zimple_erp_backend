'use strict';

/** accounts.accounts_master — supplier tier shown on the Purchase Invoice screen ("TIER: KEY FMCG DISTRIBUTOR"). Free text, optional. */
const table = { schema: 'accounts', tableName: 'accounts_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(table, 'acc_supplier_tier', { type: Sequelize.STRING(60), allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'acc_supplier_tier');
  },
};
