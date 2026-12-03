'use strict';

/**
 * purchasemgmt.supplier_statement_reconciliation_line — one entry of the supplier statement and how it matched.
 */
const table = { schema: 'purchasemgmt', tableName: 'supplier_statement_reconciliation_line' };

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
          supplier_statement_reconciliation_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          entry_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          document_no: {
            type: Sequelize.STRING(50),
            allowNull: true,
          },
          debit: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          credit: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          match_status: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          matched_doc_type: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          matched_doc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          our_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          note: {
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
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_statement_reconciliation_line_supplier_statement_recon',
        fields: ['business_id', 'supplier_statement_reconciliation_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'supplier_statement_reconciliation' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'supplier_statement_reconciliation_line_match_check',
        fields: ['match_status'],
        where: { match_status: ['matched', 'amount_mismatch', 'missing_in_books', 'missing_in_statement'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
