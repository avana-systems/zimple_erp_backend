'use strict';

/**
 * main.central_data_state — GST state codes (29 = Karnataka). Used by GSTINs, locations and place of supply.
 */
const table = { schema: 'main', tableName: 'central_data_state' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          state_code: {
            type: Sequelize.CHAR(2),
            allowNull: false,
            primaryKey: true,
            comment: 'GST state code',
          },
          state_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          is_union_territory: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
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
