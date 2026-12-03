'use strict';

/**
 * accounts.accounts_group — account groups of a business (client AccountsGroup).
 */
const table = { schema: 'accounts', tableName: 'accounts_group' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          business_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            references: { model: { schema: 'mastercreations', tableName: 'business_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          acc_grp_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          acc_grp_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          acc_grp_key: {
            type: Sequelize.STRING(40),
            allowNull: true,
            comment: 'Set on seeded groups, e.g. sundry_creditors',
          },
          nature_of_group_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          is_system: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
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
          updated_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'owner or employee id',
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          version: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
            comment: 'Optimistic locking',
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'accounts_group_nature_of_group_id_fkey',
        fields: ['business_id', 'nature_of_group_id'],
        references: { table: { schema: 'accounts', tableName: 'nature_of_group' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'accounts_group_business_id_acc_grp_code_key',
        fields: ['business_id', 'acc_grp_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'accounts_group_business_id_acc_grp_name_key',
        fields: ['business_id', 'acc_grp_name'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'accounts_group_key_uq',
        unique: true,
        fields: ['business_id', 'acc_grp_key'],
        where: { acc_grp_key: { [Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
