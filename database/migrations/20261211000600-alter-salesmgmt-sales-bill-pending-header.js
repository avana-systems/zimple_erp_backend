'use strict';

/**
 * POS Counter screen, "Hold Bill (F6)" / "Recall Held Bill (n)": a recalled cart must price the same as the one
 * that was held, so the hold now keeps what the cart had beyond item + qty + rate + discount %.
 *
 * salesmgmt.sales_bill_pending (one row per line; header values repeat on each row like customer_master_id does)
 *   pending_bill_header   JSONB: coupon_code, other_discounts, other_charges, customer_name, customer_phone,
 *                         customer_gstin, billing_address, shipping_address, sales_type_id, sales_agent_master_id,
 *                         apply_schemes, comments
 *   item_discount_amount  line discount typed as an amount (₹) instead of %
 *   item_tax_master_id    GST override chosen on the line
 *   item_serial_numbers   JSONB array of serials picked for serial-tracked items
 */
const table = { schema: 'salesmgmt', tableName: 'sales_bill_pending' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (name, spec) => queryInterface.addColumn(table, name, spec, { transaction });

      await add('pending_bill_header', { type: Sequelize.JSONB, allowNull: false, defaultValue: {} });
      await add('item_discount_amount', { type: Sequelize.DECIMAL(18, 2), allowNull: true });
      await add('item_tax_master_id', { type: Sequelize.UUID, allowNull: true });
      await add('item_serial_numbers', { type: Sequelize.JSONB, allowNull: true });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const c of ['item_serial_numbers', 'item_tax_master_id', 'item_discount_amount', 'pending_bill_header']) {
        await queryInterface.removeColumn(table, c, { transaction });
      }
    });
  },
};
