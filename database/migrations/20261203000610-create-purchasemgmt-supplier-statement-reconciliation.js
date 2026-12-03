'use strict';

/**
 * purchasemgmt.supplier_statement_reconciliation — our supplier ledger matched against the supplier's statement (SRD 4.17).
 */
const table = { schema: 'purchasemgmt', tableName: 'supplier_statement_reconciliation' };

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
          supplier_statement_reconciliation_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          account_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          period_from: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          period_to: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          our_closing_balance: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          supplier_closing_balance: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          difference_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          matched_count: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          unmatched_count: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'open',
          },
          remarks: {
            type: Sequelize.TEXT,
            allowNull: true,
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
        name: 'supplier_statement_reconciliation_account_master_id_fkey',
        fields: ['business_id', 'account_master_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'supplier_statement_reconciliation_business_id_code_key',
        fields: ['business_id', 'supplier_statement_reconciliation_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'supplier_statement_reconciliation_status_check',
        fields: ['status'],
        where: { status: ['open', 'reconciled'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
