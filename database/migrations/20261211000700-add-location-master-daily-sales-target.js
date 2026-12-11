'use strict';

/**
 * mastercreations.location_master.daily_sales_target — "DAILY TARGET (₹9.50L / day)" of the LokaERP Dashboard's
 * Multi-Entity & Depot Performance Ledger. Achievement % = month-to-date net sales ÷ (target × days elapsed).
 */
const table = { schema: 'mastercreations', tableName: 'location_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(table, 'daily_sales_target', {
      type: Sequelize.DECIMAL(18, 2),
      allowNull: true,
      comment: 'Daily net sales target (₹) for the dashboard performance ledger; NULL = no target',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'daily_sales_target');
  },
};
