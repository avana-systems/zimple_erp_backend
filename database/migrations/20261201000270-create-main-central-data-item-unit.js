'use strict';

/**
 * main.central_data_item_unit — starter units with GST UQC codes.
 */
const table = { schema: 'main', tableName: 'central_data_item_unit' };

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
          item_unit_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          item_unit_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          item_unit_uqc_code: {
            type: Sequelize.STRING(3),
            allowNull: true,
            comment: 'GST Unit Quantity Code',
          },
          item_unit_quantity_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'count',
            comment: 'count, weight, volume, length, area',
          },
          item_unit_decimals: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            defaultValue: 0,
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
