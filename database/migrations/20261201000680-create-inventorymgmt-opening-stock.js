'use strict';

/**
 * inventorymgmt.opening_stock — opening quantity of an item lot at a location for a financial year (client OpeningStock).
 * Posting creates the child-barcode lot and an opening stock_ledger row.
 */
const table = { schema: 'inventorymgmt', tableName: 'opening_stock' };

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
          opening_stock_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          financial_year_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year: {
            type: Sequelize.STRING(9),
            allowNull: false,
            comment: 'Label, e.g. 2026-27',
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_child_barcode_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Set when posted',
          },
          child_barcode: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          item_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
          },
          item_pur_rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: false,
          },
          item_mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_sale_rate: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          batch_no: {
            type: Sequelize.STRING(40),
            allowNull: true,
          },
          expiry_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'draft',
          },
          posted_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          posted_by: {
            type: Sequelize.UUID,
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
        name: 'opening_stock_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'opening_stock_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'opening_stock_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'opening_stock_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'opening_stock_status_check',
        fields: ['status'],
        where: { status: ['draft', 'posted', 'cancelled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'opening_stock_business_id_opening_stock_code_key',
        fields: ['business_id', 'opening_stock_code'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
