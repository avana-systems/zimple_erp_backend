'use strict';

/**
 * salesmgmt.sales_delivery_challan_register_details — lines of sales_delivery_challan_register.
 */
const table = { schema: 'salesmgmt', tableName: 'sales_delivery_challan_register_details' };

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
          sales_delivery_challan_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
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
            allowNull: false,
            defaultValue: '0',
          },
          item_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: true,
          },
          discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          discount_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          item_tax_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_gst_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          cess_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          taxable_value: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          cgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          sgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          igst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          cess_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          item_row_total: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          source_line_id: {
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
        name: 'sales_delivery_challan_register_details_sales_delivery_challan_',
        fields: ['business_id', 'sales_delivery_challan_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_delivery_challan_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_delivery_challan_register_details_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_delivery_challan_register_details_item_child_barcode_id_f',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_delivery_challan_register_details_item_tax_master_id_fkey',
        fields: ['business_id', 'item_tax_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_tax_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
