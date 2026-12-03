'use strict';

/**
 * main.central_data_sales_return_type — starter return reasons (client CentralDataSalesReturnType).
 */
const table = { schema: 'main', tableName: 'central_data_sales_return_type' };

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
          sales_return_type_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          sales_return_type_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          sales_return_type_symbol: {
            type: Sequelize.STRING(20),
            allowNull: false,
          },
          purpose: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          restock_default: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            comment: 'Returned goods go back to sellable stock by default',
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
