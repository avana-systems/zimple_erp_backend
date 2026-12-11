'use strict';

/**
 * purchasemgmt.purchase_invoice_register.counter_master_id — "Purchase Entry Counter #01" of the LokaERP Purchase
 * Invoice entry screen: the counter (salesmgmt.counter_master, same location) the bill was keyed in at.
 * The purchaser is the existing created_by.
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_invoice_register' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        table,
        'counter_master_id',
        { type: Sequelize.UUID, allowNull: true, comment: 'Counter the bill was entered at (same location)' },
        { transaction },
      );
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_counter_master_id_fkey',
        fields: ['business_id', 'counter_master_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'counter_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addIndex(table, {
        name: 'purchase_invoice_register_counter_idx',
        fields: ['business_id', 'counter_master_id'],
        where: { counter_master_id: { [Sequelize.Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(table, 'purchase_invoice_register_counter_idx', { transaction });
      await queryInterface.removeConstraint(table, 'purchase_invoice_register_counter_master_id_fkey', { transaction });
      await queryInterface.removeColumn(table, 'counter_master_id', { transaction });
    });
  },
};
