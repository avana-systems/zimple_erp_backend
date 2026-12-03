'use strict';

/**
 * purchasemgmt.purchase_challan_register_details / purchase_invoice_register_details — consignment lines (SRD 5.35):
 * goods received on consignment stay the supplier's property until sold; their lots are flagged is_consignment.
 */
const TABLES = [
  { schema: 'purchasemgmt', tableName: 'purchase_challan_register_details' },
  { schema: 'purchasemgmt', tableName: 'purchase_invoice_register_details' },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const table of TABLES) {
        await queryInterface.addColumn(table, 'is_consignment', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false }, { transaction });
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const table of TABLES) await queryInterface.removeColumn(table, 'is_consignment', { transaction });
    });
  },
};
