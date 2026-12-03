'use strict';

/**
 * inventorymgmt.stock_manipulation — a stock adjustment of one lot at a location (client StockManipulation).
 * Posted on creation; cancelling writes a reversing ledger row.
 */
const table = { schema: 'inventorymgmt', tableName: 'stock_manipulation' };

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
          stock_manipulation_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          stock_manipulation_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_child_barcode_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          child_barcode: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          item_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            comment: 'Positive; direction comes from the type operator',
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
          stock_manipulation_comments: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          stock_manipulation_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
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
        name: 'stock_manipulation_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_manipulation_stock_manipulation_type_id_fkey',
        fields: ['business_id', 'stock_manipulation_type_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'stock_manipulation_type' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_manipulation_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_manipulation_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'stock_manipulation_status_check',
        fields: ['status'],
        where: { status: ['draft', 'posted', 'cancelled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'stock_manipulation_business_id_code_key',
        fields: ['business_id', 'stock_manipulation_code'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
