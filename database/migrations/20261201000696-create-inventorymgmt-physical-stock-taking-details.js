'use strict';

/**
 * inventorymgmt.physical_stock_taking_details — counted quantity per lot; variance posts on approval.
 */
const table = { schema: 'inventorymgmt', tableName: 'physical_stock_taking_details' };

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
          physical_stock_taking_id: {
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
          item_child_barcode: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          system_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: true,
            comment: 'Register quantity when posted',
          },
          item_child_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            comment: 'Counted quantity',
          },
          variance_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: true,
            comment: 'counted - system, set when posted',
          },
          item_child_purchase_rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: true,
          },
          item_child_mrp: {
            type: Sequelize.DECIMAL(18, 2),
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
        name: 'physical_stock_taking_details_physical_stock_taking_id_fkey',
        fields: ['business_id', 'physical_stock_taking_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'physical_stock_taking' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'physical_stock_taking_details_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'physical_stock_taking_details_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'physical_stock_taking_details_lot_key',
        fields: ['business_id', 'physical_stock_taking_id', 'item_child_barcode_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
