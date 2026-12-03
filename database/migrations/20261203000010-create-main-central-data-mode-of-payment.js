'use strict';

/**
 * main.central_data_mode_of_payment — starter payment modes (client CentralDataModeOfPayment).
 */
const table = { schema: 'main', tableName: 'central_data_mode_of_payment' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          mop_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          mop_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          mop_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'cash, card, upi, wallet, bank, credit_note, credit, other',
          },
          mop_commission_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
        },
        { transaction },
      );

    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
