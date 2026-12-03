'use strict';

/**
 * purchasemgmt.supplier_payment_allocation — part of a payment settled against an invoice.
 */
const table = { schema: 'purchasemgmt', tableName: 'supplier_payment_allocation' };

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
          supplier_payment_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          purchase_invoice_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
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
        name: 'supplier_payment_allocation_supplier_payment_id_fkey',
        fields: ['business_id', 'supplier_payment_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'supplier_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_payment_allocation_purchase_invoice_register_id_fkey',
        fields: ['business_id', 'purchase_invoice_register_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_invoice_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
