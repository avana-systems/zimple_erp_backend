'use strict';

/**
 * inventorymgmt.stock_transfer_register — stock moved between locations: dispatch, then receipt (SRD 5.19-5.21).
 */
const table = { schema: 'inventorymgmt', tableName: 'stock_transfer_register' };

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
          stock_transfer_register_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          transfer_no: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          transfer_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          from_location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          to_location_master_id: {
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
          total_value: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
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
          dispatched_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          dispatched_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          received_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          received_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          received_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          receipt_remarks: {
            type: Sequelize.TEXT,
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
        name: 'stock_transfer_register_from_location_master_id_fkey',
        fields: ['business_id', 'from_location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_transfer_register_to_location_master_id_fkey',
        fields: ['business_id', 'to_location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'stock_transfer_register_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'stock_transfer_register_business_id_code_key',
        fields: ['business_id', 'stock_transfer_register_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'stock_transfer_register_no_key',
        fields: ['business_id', 'financial_year_id', 'transfer_no'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'stock_transfer_register_status_check',
        fields: ['status'],
        where: { status: ['draft', 'dispatched', 'received', 'cancelled'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
