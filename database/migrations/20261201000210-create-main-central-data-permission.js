'use strict';

/** main.central_data_permission — catalogue of actions a role can be allowed, e.g. sales.invoice.void. */
const table = { schema: 'main', tableName: 'central_data_permission' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(table, {
      permission_code: {
        type: Sequelize.TEXT,
        allowNull: false,
        primaryKey: true,
        comment: '<module>.<resource>.<action>',
      },
      permission_module: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      permission_action: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      permission_description: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
