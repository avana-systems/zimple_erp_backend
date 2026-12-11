'use strict';

/**
 * customermgmt.customer_master_audit — "View / Audit" on the Create & Edit Customer screen: one append-only row per
 * change to a customer, with the fields that changed ({ field: { from, to } }) and who made it.
 */
const table = { schema: 'customermgmt', tableName: 'customer_master_audit' };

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
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          action: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'create | quick_add | update | gstin_verify',
          },
          customer_version: {
            type: Sequelize.INTEGER,
            allowNull: true,
            comment: 'customer_master.version after the change',
          },
          changes: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
            comment: '{ field: { from, to } }',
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
            comment: 'owner or employee id; null for system jobs',
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_master_audit_action_check',
        fields: ['action'],
        where: { action: ['create', 'quick_add', 'update', 'gstin_verify'] },
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'customer_master_audit_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addIndex(table, {
        name: 'customer_master_audit_customer_idx',
        fields: ['business_id', 'customer_master_id', 'created_at'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
