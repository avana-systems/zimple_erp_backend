'use strict';

/**
 * customermgmt.customer_master — last GST portal check of the customer's GSTIN / UIN, so the edit screen can show
 * "GSTIN Verified & Active" / "Auto-validated via GSTN API: Active Regular Taxpayer" without calling the portal again.
 * Filled when the GSTIN is saved (if a GST Suvidha Provider is connected) and by POST /customer-masters/:id/gstin/verify;
 * cleared when the GSTIN changes and could not be checked.
 */
const table = { schema: 'customermgmt', tableName: 'customer_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        table,
        'customer_gstin_status',
        { type: Sequelize.TEXT, allowNull: true, comment: 'Portal status, e.g. Active, Cancelled, Suspended' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_gstin_taxpayer_type',
        { type: Sequelize.TEXT, allowNull: true, comment: 'Portal taxpayer type, e.g. Regular, Composition, UN Body' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_gstin_legal_name',
        { type: Sequelize.TEXT, allowNull: true, comment: 'Legal name on the GST registration' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_gstin_verified_at',
        { type: Sequelize.DATE, allowNull: true, comment: 'When the portal last confirmed the GSTIN / UIN' },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const column of ['customer_gstin_verified_at', 'customer_gstin_legal_name', 'customer_gstin_taxpayer_type', 'customer_gstin_status']) {
        await queryInterface.removeColumn(table, column, { transaction });
      }
    });
  },
};
