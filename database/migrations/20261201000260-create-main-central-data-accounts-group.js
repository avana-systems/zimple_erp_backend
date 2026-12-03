'use strict';

/**
 * main.central_data_accounts_group — starter account groups (client CentralDataAccountsGroup); suppliers sit in Sundry Creditors.
 */
const table = { schema: 'main', tableName: 'central_data_accounts_group' };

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
          acc_grp_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          acc_grp_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          acc_grp_key: {
            type: Sequelize.STRING(40),
            allowNull: false,
            unique: true,
            comment: 'Stable key used by the app, e.g. sundry_creditors',
          },
          nog_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            references: { model: { schema: 'main', tableName: 'central_data_nature_of_group' }, key: 'nog_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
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
