'use strict';

/** main.central_data_currency — ISO currencies (client CentralDataCurrency). */
const table = { schema: 'main', tableName: 'central_data_currency' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(table, {
      currency_code: {
        type: Sequelize.CHAR(3),
        allowNull: false,
        primaryKey: true,
        comment: 'ISO 4217 code, e.g. INR',
      },
      currency_name: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      currency_symbol: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      currency_minor_units: {
        type: Sequelize.SMALLINT,
        allowNull: false,
        defaultValue: 2,
        comment: 'Decimal places',
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
