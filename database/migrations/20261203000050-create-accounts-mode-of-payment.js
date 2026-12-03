'use strict';

/**
 * accounts.mode_of_payment — payment modes of a business (client ModeOfPayment).
 */
const table = { schema: 'accounts', tableName: 'mode_of_payment' };

module.exports = {
  async up(queryInterface, Sequelize) {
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
          mop_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          mop_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          mop_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'cash',
          },
          mop_account_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Ledger the money lands in',
          },
          mop_commission_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          mop_commission_ledger_id: {
            type: Sequelize.UUID,
            allowNull: true,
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
        type: 'unique',
        name: 'mode_of_payment_business_id_mop_code_key',
        fields: ['business_id', 'mop_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'mode_of_payment_business_id_mop_name_key',
        fields: ['business_id', 'mop_name'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'mode_of_payment_mop_account_id_fkey',
        fields: ['business_id', 'mop_account_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'mode_of_payment_mop_commission_ledger_id_fkey',
        fields: ['business_id', 'mop_commission_ledger_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'mode_of_payment_mop_type_check',
        fields: ['mop_type'],
        where: { mop_type: ['cash', 'card', 'upi', 'wallet', 'bank', 'credit_note', 'credit', 'other'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
