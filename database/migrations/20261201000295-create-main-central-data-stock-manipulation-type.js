'use strict';

/**
 * main.central_data_stock_manipulation_type — starter stock adjustment reasons.
 */
const table = { schema: 'main', tableName: 'central_data_stock_manipulation_type' };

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
          stock_manipulation_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          stock_manipulation_type: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          stock_manipulation_operator: {
            type: Sequelize.STRING(1),
            allowNull: false,
            comment: '\'+\' adds stock, \'-\' removes it',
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
