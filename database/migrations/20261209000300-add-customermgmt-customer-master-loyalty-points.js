'use strict';

/** customermgmt.customer_master — loyalty points balance (kept in step with customer_loyalty_ledger). */
const table = { schema: 'customermgmt', tableName: 'customer_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        table,
        'customer_loyalty_points',
        { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: 'Current balance; every change has a customer_loyalty_ledger row' },
        { transaction },
      );
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_master_loyalty_points_check',
        fields: ['customer_loyalty_points'],
        where: { customer_loyalty_points: { [Sequelize.Op.gte]: 0 } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'customer_loyalty_points');
  },
};
