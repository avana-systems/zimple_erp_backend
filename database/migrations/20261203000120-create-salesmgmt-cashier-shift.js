'use strict';

/**
 * salesmgmt.cashier_shift — a till session on a counter: opening float, cash movements, closing count (SRD 3.21).
 */
const table = { schema: 'salesmgmt', tableName: 'cashier_shift' };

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
          cashier_shift_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          counter_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          employee_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Cashier; null = owner',
          },
          business_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          opened_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          opened_by: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          opening_float: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'open',
          },
          closed_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          closed_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          expected_cash: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          counted_cash: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          cash_difference: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          closing_notes: {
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
        name: 'cashier_shift_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'cashier_shift_counter_master_id_fkey',
        fields: ['business_id', 'counter_master_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'counter_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'cashier_shift_employee_master_id_fkey',
        fields: ['business_id', 'employee_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'cashier_shift_business_id_code_key',
        fields: ['business_id', 'cashier_shift_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'cashier_shift_status_check',
        fields: ['status'],
        where: { status: ['open', 'closed'] },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'cashier_shift_one_open_per_counter',
        unique: true,
        fields: ['business_id', 'counter_master_id'],
        where: { status: 'open' },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
