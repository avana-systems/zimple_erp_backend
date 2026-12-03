'use strict';

/**
 * purchasemgmt.purchase_requisition_register — internal request to buy (SRD 4.13).
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_requisition_register' };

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
          purchase_requisition_register_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          requisition_no: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          requisition_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year: {
            type: Sequelize.STRING(9),
            allowNull: false,
          },
          required_by: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          priority: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'normal',
          },
          requested_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'draft',
          },
          submitted_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          approved_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          approved_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          rejection_reason: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          converted_purchase_order_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          remarks: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          cancelled_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          cancelled_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          cancel_reason: {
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
        name: 'purchase_requisition_register_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_requisition_register_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_requisition_register_converted_purchase_order_id_fkey',
        fields: ['business_id', 'converted_purchase_order_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_order_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'purchase_requisition_register_business_id_code_key',
        fields: ['business_id', 'purchase_requisition_register_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_requisition_register_status_check',
        fields: ['status'],
        where: { status: ['draft', 'submitted', 'approved', 'rejected', 'converted', 'cancelled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_requisition_register_priority_check',
        fields: ['priority'],
        where: { priority: ['low', 'normal', 'high', 'urgent'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
