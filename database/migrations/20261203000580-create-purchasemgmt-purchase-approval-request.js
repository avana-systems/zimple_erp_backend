'use strict';

/**
 * purchasemgmt.purchase_approval_request — the approval queue.
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_approval_request' };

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
          purchase_approval_request_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          document_type: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          document_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          document_no: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          purchase_approval_rule_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'pending',
          },
          requested_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          requested_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          decided_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          decided_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          decision_remarks: {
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
        name: 'purchase_approval_request_purchase_approval_rule_id_fkey',
        fields: ['business_id', 'purchase_approval_rule_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_approval_rule' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'purchase_approval_request_business_id_code_key',
        fields: ['business_id', 'purchase_approval_request_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_approval_request_status_check',
        fields: ['status'],
        where: { status: ['pending', 'approved', 'rejected', 'cancelled'] },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'purchase_approval_request_doc_idx',
        fields: ['business_id', 'document_type', 'document_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
