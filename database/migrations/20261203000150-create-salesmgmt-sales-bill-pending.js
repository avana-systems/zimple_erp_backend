'use strict';

/**
 * salesmgmt.sales_bill_pending — held / parked POS bills, one row per line, grouped by pending_bill_ref (client SalesBillPending).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_bill_pending' };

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
          pending_bill_ref: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          pending_bill_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          counter_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          line_no: {
            type: Sequelize.SMALLINT,
            allowNull: false,
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_barcode: {
            type: Sequelize.STRING(64),
            allowNull: true,
          },
          item_child_barcode_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_child_barcode: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          item_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          item_mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_pur_rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: true,
          },
          item_sale_rate: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '0',
          },
          item_discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          item_gst: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          item_row_total: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          employee_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          created_by: {
            type: Sequelize.UUID,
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
        name: 'sales_bill_pending_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_bill_pending_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_bill_pending_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_bill_pending_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'sales_bill_pending_ref_idx',
        fields: ['business_id', 'pending_bill_ref'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
