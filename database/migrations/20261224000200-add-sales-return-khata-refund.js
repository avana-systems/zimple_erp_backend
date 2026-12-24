'use strict';

/**
 * salesmgmt.sales_return_register.refund_method 'khata' — "Adjust in Khata / Ledger" on the Sales Return & Credit Note screen:
 * the return's credit note pays the customer's other open bills (oldest first); anything left stays on the note.
 */
const table = { schema: 'salesmgmt', tableName: 'sales_return_register' };
const NAME = 'sales_return_register_refund_method_check';
const OLD = ['cash', 'original_mop', 'credit_note', 'bank', 'none'];

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(table, NAME, { transaction });
      await queryInterface.addConstraint(table, { type: 'check', name: NAME, fields: ['refund_method'], where: { refund_method: [...OLD, 'khata'] }, transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // Khata returns already settled through their credit note; record them as credit-note refunds.
      await queryInterface.bulkUpdate(table, { refund_method: 'credit_note' }, { refund_method: 'khata' }, { transaction });
      await queryInterface.removeConstraint(table, NAME, { transaction });
      await queryInterface.addConstraint(table, { type: 'check', name: NAME, fields: ['refund_method'], where: { refund_method: OLD }, transaction });
    });
  },
};
