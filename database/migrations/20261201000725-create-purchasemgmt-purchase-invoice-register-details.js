'use strict';

/**
 * purchasemgmt.purchase_invoice_register_details — lines of purchase_invoice_register.
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_invoice_register_details' };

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
          purchase_invoice_register_id: {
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
            comment: 'Barcode scanned, if any',
          },
          item_child_barcode_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Lot received / returned; set when posted',
          },
          item_child_barcode: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          purchase_challan_register_details_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_child_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            comment: 'Quantity (client item_child_sales_qty)',
          },
          item_child_free_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: 0,
          },
          item_child_purchase_rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: false,
          },
          item_child_mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_child_sales_rate: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: 0,
          },
          discount_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          item_tax_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          gst_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: 0,
          },
          cess_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: 0,
          },
          taxable_value: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          cgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          sgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          igst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          cess_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          line_total: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          batch_no: {
            type: Sequelize.STRING(40),
            allowNull: true,
          },
          mfg_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          expiry_date: {
            type: Sequelize.DATEONLY,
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
        name: 'purchase_invoice_register_details_purchase_invoice_register_id_',
        fields: ['business_id', 'purchase_invoice_register_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_invoice_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_details_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_details_item_tax_master_id_fkey',
        fields: ['business_id', 'item_tax_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_tax_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'purchase_invoice_register_details_line_key',
        fields: ['business_id', 'purchase_invoice_register_id', 'line_no'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_details_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_details_purchase_challan_register_det',
        fields: ['business_id', 'purchase_challan_register_details_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_challan_register_details' }, fields: ['business_id', 'id'] },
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
