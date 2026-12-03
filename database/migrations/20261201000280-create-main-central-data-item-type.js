'use strict';

/**
 * main.central_data_item_type — finished goods, raw material, service, consumable (client CentralDataItemType).
 */
const table = { schema: 'main', tableName: 'central_data_item_type' };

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
          item_type_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          item_type_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          item_type_symbol: {
            type: Sequelize.STRING(10),
            allowNull: false,
          },
          is_stock_tracked: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            comment: 'false for services',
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
