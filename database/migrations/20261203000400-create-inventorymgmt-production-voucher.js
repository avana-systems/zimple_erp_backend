'use strict';

/**
 * inventorymgmt.production_voucher — consumes components and produces a finished lot (SRD 5.24).
 */
const table = { schema: 'inventorymgmt', tableName: 'production_voucher' };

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
          production_voucher_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          voucher_no: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          voucher_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year: {
            type: Sequelize.STRING(9),
            allowNull: false,
          },
          item_bom_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          finished_item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          produced_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '0',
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
          item_sale_rate: {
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
          total_component_cost: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          extra_cost: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          unit_cost: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: true,
          },
          remarks: {
            type: Sequelize.TEXT,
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
        name: 'production_voucher_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'production_voucher_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'production_voucher_item_bom_id_fkey',
        fields: ['business_id', 'item_bom_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_bom' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'production_voucher_finished_item_master_id_fkey',
        fields: ['business_id', 'finished_item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'production_voucher_item_child_barcode_id_fkey',
        fields: ['business_id', 'item_child_barcode_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_child_barcode' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'production_voucher_business_id_code_key',
        fields: ['business_id', 'production_voucher_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'production_voucher_status_check',
        fields: ['status'],
        where: { status: ['draft', 'posted', 'cancelled'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
