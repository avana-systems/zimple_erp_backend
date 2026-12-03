'use strict';

/**
 * inventorymgmt.item_child_barcode — a stock lot: one item at one purchase rate / MRP / sale rate / batch.
 * Created by the posting service on receipt; its child barcode is printed on price tags and scanned at billing.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_child_barcode' };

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
          item_child_barcode: {
            type: Sequelize.STRING(30),
            allowNull: false,
            comment: 'Generated, unique per business',
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_child_purchase_rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: false,
            comment: 'Unit cost',
          },
          item_child_mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_child_sales_rate: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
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
          accounts_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Supplier of the first receipt',
          },
          source_doc_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'opening_stock, purchase_challan, purchase_invoice, stock_manipulation',
          },
          source_doc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_child_barcode_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_child_barcode_accounts_master_id_fkey',
        fields: ['business_id', 'accounts_master_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_child_barcode_business_id_item_child_barcode_key',
        fields: ['business_id', 'item_child_barcode'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'item_child_barcode_item_idx',
        fields: ['business_id', 'item_master_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
