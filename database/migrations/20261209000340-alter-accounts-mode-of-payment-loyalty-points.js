'use strict';

/** accounts.mode_of_payment — new mop_type loyalty_points (redeem a customer's loyalty points at billing). */
const table = { schema: 'accounts', tableName: 'mode_of_payment' };

const OLD = ['cash', 'card', 'upi', 'wallet', 'bank', 'credit_note', 'credit', 'other'];
const NEW = [...OLD, 'loyalty_points'];

const setCheck = async (queryInterface, values, transaction) => {
  await queryInterface.removeConstraint(table, 'mode_of_payment_mop_type_check', { transaction });
  await queryInterface.addConstraint(table, {
    type: 'check',
    name: 'mode_of_payment_mop_type_check',
    fields: ['mop_type'],
    where: { mop_type: values },
    transaction,
  });
};

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) => setCheck(queryInterface, NEW, transaction));
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkDelete(table, { mop_type: 'loyalty_points' }, { transaction });
      await setCheck(queryInterface, OLD, transaction);
    });
  },
};
