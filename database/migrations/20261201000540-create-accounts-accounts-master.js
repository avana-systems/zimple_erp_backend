'use strict';

/**
 * accounts.accounts_master — a ledger account (client AccountsMaster). Suppliers are accounts in Sundry Creditors.
 */
const table = { schema: 'accounts', tableName: 'accounts_master' };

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
          accounts_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          acc_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          accounts_group_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          acc_bill_wise: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            comment: 'Track outstanding bill by bill',
          },
          acc_cred_period: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
            comment: 'Credit days',
          },
          acc_cred_limit: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          acc_add1: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          acc_add2: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          acc_city: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          acc_pincode: {
            type: Sequelize.STRING(6),
            allowNull: true,
          },
          acc_state_code: {
            type: Sequelize.CHAR(2),
            allowNull: true,
            references: { model: { schema: 'main', tableName: 'central_data_state' }, key: 'state_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          acc_gstin: {
            type: Sequelize.CHAR(15),
            allowNull: true,
          },
          acc_pan: {
            type: Sequelize.CHAR(10),
            allowNull: true,
          },
          acc_mob: {
            type: Sequelize.STRING(15),
            allowNull: true,
            comment: 'E.164',
          },
          acc_phone: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          acc_email: {
            type: Sequelize.CITEXT,
            allowNull: true,
          },
          acc_opp_bal: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
            comment: 'Opening balance',
          },
          acc_opp_bal_type: {
            type: Sequelize.STRING(2),
            allowNull: false,
            defaultValue: 'Cr',
            comment: 'Dr or Cr',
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
        name: 'accounts_master_accounts_group_id_fkey',
        fields: ['business_id', 'accounts_group_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_group' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'accounts_master_opp_bal_type_check',
        fields: ['acc_opp_bal_type'],
        where: { acc_opp_bal_type: ['Dr', 'Cr'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'accounts_master_business_id_accounts_master_code_key',
        fields: ['business_id', 'accounts_master_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'accounts_master_business_id_acc_name_key',
        fields: ['business_id', 'acc_name'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'accounts_master_gstin_uq',
        unique: true,
        fields: ['business_id', 'acc_gstin'],
        where: { acc_gstin: { [Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
