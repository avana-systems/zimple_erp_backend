'use strict';

/**
 * inventorymgmt.stock_quarantine — damaged / quarantined stock held out of sellable stock until released or written off (SRD 5.33).
 */
const table = { schema: 'inventorymgmt', tableName: 'stock_quarantine' };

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
          stock_quarantine_code: {
            type: Sequelize.INTEGER,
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
          item_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '0',
          },
          released_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '0',
          },
          written_off_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '0',
          },
          reason: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          source_doc_type: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          source_doc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'quarantined',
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
        name: 'stock_quarantine_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_quarantine_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_quarantine_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'stock_quarantine_business_id_code_key',
        fields: ['business_id', 'stock_quarantine_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'stock_quarantine_status_check',
        fields: ['status'],
        where: { status: ['quarantined', 'closed'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
