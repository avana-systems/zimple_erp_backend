'use strict';

/**
 * main.central_data_nature_of_group — Assets, Liabilities, Income, Expenses (client CentralDataNatureOfGroup).
 */
const table = { schema: 'main', tableName: 'central_data_nature_of_group' };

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
          nog_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          nog_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          nog_symbol: {
            type: Sequelize.STRING(10),
            allowNull: false,
            comment: 'Dr or Cr: normal balance side',
          },
          nog_operator: {
            type: Sequelize.STRING(1),
            allowNull: false,
            comment: '\'+\' or \'-\' in the balance sheet / P&L',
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
