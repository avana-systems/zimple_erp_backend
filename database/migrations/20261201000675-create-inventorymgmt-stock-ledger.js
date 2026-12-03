'use strict';

/**
 * inventorymgmt.stock_ledger — every stock in and out (SRD 1.3): signed quantity, cost, source document.
 * Append-only: corrections are reversing rows, never updates.
 */
const table = { schema: 'inventorymgmt', tableName: 'stock_ledger' };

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
          posted_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          movement_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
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
            allowNull: false,
          },
          qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            comment: 'Signed: + in, - out',
          },
          unit_cost: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: false,
          },
          value: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            comment: 'qty x unit_cost',
          },
          balance_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            comment: 'Lot quantity at the location after this row',
          },
          movement_type: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          source_doc_type: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          source_doc_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          source_line_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          reverses_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Ledger row this one reverses',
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
        name: 'stock_ledger_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_ledger_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_ledger_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'stock_ledger_movement_type_check',
        fields: ['movement_type'],
        where: { movement_type: ['opening', 'purchase_receipt', 'purchase_return', 'adjustment_in', 'adjustment_out', 'stock_take_in', 'stock_take_out', 'reversal'] },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'stock_ledger_item_idx',
        fields: ['business_id', 'item_master_id', 'posted_at'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'stock_ledger_source_idx',
        fields: ['business_id', 'source_doc_type', 'source_doc_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
