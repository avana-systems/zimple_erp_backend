'use strict';

/**
 * New Purchase Order screen:
 * - purchase_order_register.payment_terms_days / payment_terms — "PAYMENT TERMS: Net 30 Days". Defaults to the
 *   supplier's credit period (accounts_master.acc_cred_period) when not sent.
 * - purchase_order_register_details.sale_price_tiers — the line's "Tier Pricing" (T1 Qty≥1 ₹138, T2 Qty≥10 9% MD…),
 *   a snapshot priced against the line MRP: [{ tier_no, label, min_qty, price_basis, sale_rate, markdown_pct }].
 *   NULL = leave the item's tiers alone. Applied to inventorymgmt.item_price_tier when a GRN / bill against the
 *   order is posted (selling prices change when the stock arrives, not when the order is issued).
 */
const header = { schema: 'purchasemgmt', tableName: 'purchase_order_register' };
const details = { schema: 'purchasemgmt', tableName: 'purchase_order_register_details' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(header, 'payment_terms_days', {
        type: Sequelize.INTEGER,
        allowNull: true,
        comment: 'Credit days agreed on the order (Net N Days); 0 = immediate',
      }, { transaction });
      await queryInterface.addColumn(header, 'payment_terms', {
        type: Sequelize.STRING(100),
        allowNull: true,
        comment: 'Payment terms as printed on the order ("Net 30 Days", "50% advance")',
      }, { transaction });
      await queryInterface.addConstraint(header, {
        type: 'check',
        name: 'purchase_order_register_payment_terms_days_check',
        fields: ['payment_terms_days'],
        where: { [Op.or]: [{ payment_terms_days: null }, { payment_terms_days: { [Op.between]: [0, 365] } }] },
        transaction,
      });
      await queryInterface.addColumn(details, 'sale_price_tiers', {
        type: Sequelize.JSONB,
        allowNull: true,
        comment: 'Planned selling tiers for the item, applied to item_price_tier on receipt: [{ tier_no, min_qty, price_basis, sale_rate, markdown_pct }]',
      }, { transaction });
      await queryInterface.addColumn(details, 'sale_price_tiers_applied_at', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'When sale_price_tiers were written to the item (first GRN / bill posted against the order); applied once',
      }, { transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn(details, 'sale_price_tiers_applied_at', { transaction });
      await queryInterface.removeColumn(details, 'sale_price_tiers', { transaction });
      await queryInterface.removeConstraint(header, 'purchase_order_register_payment_terms_days_check', { transaction });
      await queryInterface.removeColumn(header, 'payment_terms', { transaction });
      await queryInterface.removeColumn(header, 'payment_terms_days', { transaction });
    });
  },
};
