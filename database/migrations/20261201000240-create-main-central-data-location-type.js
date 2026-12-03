'use strict';

/**
 * main.central_data_location_type — starter location types copied into every new business (client CentralDataLocationType).
 */
const table = { schema: 'main', tableName: 'central_data_location_type' };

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
          location_type_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          location_type_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          purpose: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          is_sale_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_purchase_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_stock_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_production_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          employee_limit: {
            type: Sequelize.INTEGER,
            allowNull: true,
            comment: 'NULL = no limit',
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
