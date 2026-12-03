'use strict';

/** purchasemgmt.purchase_invoice_register — the community bill share an invoice was imported from. */
const table = { schema: 'purchasemgmt', tableName: 'purchase_invoice_register' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(table, 'community_share_code', { type: Sequelize.STRING(16), allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'community_share_code');
  },
};
