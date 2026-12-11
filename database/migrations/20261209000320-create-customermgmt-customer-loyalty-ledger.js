'use strict';

/**
 * customermgmt.customer_loyalty_ledger — append-only history of a customer's loyalty points:
 * earned on bills, redeemed as a payment, reversed by voids / returns, and manual adjustments.
 */
const table = { schema: 'customermgmt', tableName: 'customer_loyalty_ledger' };

const ENTRY_TYPES = ['earn', 'redeem', 'reverse_earn', 'reverse_redeem', 'adjust'];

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
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          entry_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: ENTRY_TYPES.join(', '),
          },
          points: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Signed: + adds to the balance, - takes from it',
          },
          balance_after: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
            comment: 'Bill value the points were earned on, or rupees redeemed',
          },
          sales_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          sales_return_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          note: {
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
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'customer_loyalty_ledger_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'customer_loyalty_ledger_sales_register_id_fkey',
        fields: ['business_id', 'sales_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'customer_loyalty_ledger_sales_return_register_id_fkey',
        fields: ['business_id', 'sales_return_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_return_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_loyalty_ledger_entry_type_check',
        fields: ['entry_type'],
        where: { entry_type: ENTRY_TYPES },
        transaction,
      });
      await queryInterface.addIndex(table, {
        name: 'customer_loyalty_ledger_customer_idx',
        fields: ['business_id', 'customer_master_id', 'created_at'],
        transaction,
      });
      await queryInterface.addIndex(table, {
        name: 'customer_loyalty_ledger_bill_idx',
        fields: ['business_id', 'sales_register_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
