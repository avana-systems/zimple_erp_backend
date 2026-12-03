'use strict';

/**
 * salesmgmt.sales_register_status_control — order lifecycle of a bill: received, packed, dispatched, delivered, paid (client SalesRegisterSatusControl).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_register_status_control' };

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
          status_control_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          sales_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          is_order_received: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_order_received_timestamp: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          is_order_packed: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_order_packed_timestamp: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          is_order_dispatched: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_order_dispatched_timestamp: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          customer_otp: {
            type: Sequelize.STRING(10),
            allowNull: true,
          },
          is_order_delivered: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_order_delivered_timestamp: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          customer_signature_url: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          is_payment_complete: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_payment_complete_timestamp: {
            type: Sequelize.DATE,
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
        name: 'sales_register_status_control_sales_register_id_fkey',
        fields: ['business_id', 'sales_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_register_status_control_bill_key',
        fields: ['business_id', 'sales_register_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
