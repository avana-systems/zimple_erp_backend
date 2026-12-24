'use strict';

/**
 * Proforma Invoice Register: "Advance Paid / Awaiting Advance".
 * - salesmgmt.sales_order_advance.sales_proforma_register_id — the proforma an advance was taken against. A proforma
 *   made from a sales order keeps the order as the holder (sales_order_register_id set too), so the order and its
 *   proforma share one advance balance. A standalone proforma (blank, or from a quotation) holds advances on its own
 *   (sales_order_register_id NULL).
 * - sales_order_register_id becomes nullable; every advance still needs a holder (order or proforma).
 * Receipt numbers, shift cash and day-end totals are unchanged: they key on the receipt and the shift.
 */
const advance = { schema: 'salesmgmt', tableName: 'sales_order_advance' };
const proforma = { schema: 'salesmgmt', tableName: 'sales_proforma_register' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(advance, 'sales_proforma_register_id', {
        type: Sequelize.UUID,
        allowNull: true,
        comment: 'Proforma the advance was taken against; alone (order id NULL) for a standalone proforma',
      }, { transaction });
      await queryInterface.addConstraint(advance, {
        type: 'foreign key',
        name: 'sales_order_advance_proforma_fkey',
        fields: ['business_id', 'sales_proforma_register_id'],
        references: { table: proforma, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.changeColumn(advance, 'sales_order_register_id', { type: Sequelize.UUID, allowNull: true }, { transaction });
      await queryInterface.addConstraint(advance, {
        type: 'check',
        name: 'sales_order_advance_holder_check',
        fields: ['sales_order_register_id'],
        where: { [Op.or]: [{ sales_order_register_id: { [Op.ne]: null } }, { sales_proforma_register_id: { [Op.ne]: null } }] },
        transaction,
      });
      await queryInterface.addIndex(advance, { name: 'sales_order_advance_proforma_idx', fields: ['business_id', 'sales_proforma_register_id'], transaction });
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(advance, 'sales_order_advance_holder_check', { transaction });
      await queryInterface.removeIndex(advance, 'sales_order_advance_proforma_idx', { transaction });
      await queryInterface.removeConstraint(advance, 'sales_order_advance_proforma_fkey', { transaction });
      await queryInterface.removeColumn(advance, 'sales_proforma_register_id', { transaction });
      // Fails while standalone-proforma advances exist; refund or move them first.
      await queryInterface.changeColumn(advance, 'sales_order_register_id', { type: Sequelize.UUID, allowNull: false }, { transaction });
    });
  },
};
