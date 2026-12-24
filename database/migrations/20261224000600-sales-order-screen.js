'use strict';

/**
 * New Sales Order screen:
 * - salesmgmt.sales_order_register.customer_po_ref / customer_po_date — "CUSTOMER PO REF" (buyer's purchase order).
 * - inventorymgmt.item_price_tier — "Tier Pricing": quantity breaks per item (Qty ≥ min_qty), priced either as a
 *   sale rate or as a markdown % off MRP. Applied to quotations / orders / proformas / challans when no rate is sent.
 * - salesmgmt.sales_order_advance — "Advance Recd": money received against an order (cash / UPI / card / bank), counted
 *   in the cashier shift it was taken in, adjusted automatically when the order is invoiced, refundable while unadjusted.
 * - salesmgmt.sales_register_mop.sales_order_advance_id — a bill payment row that consumes an advance (no new money).
 */
const order = { schema: 'salesmgmt', tableName: 'sales_order_register' };
const tier = { schema: 'inventorymgmt', tableName: 'item_price_tier' };
const advance = { schema: 'salesmgmt', tableName: 'sales_order_advance' };
const mop = { schema: 'salesmgmt', tableName: 'sales_register_mop' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;
    const business = {
      type: Sequelize.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: { schema: 'mastercreations', tableName: 'business_master' }, key: 'id' },
      onUpdate: 'NO ACTION',
      onDelete: 'NO ACTION',
    };
    const id = { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') };
    const audit = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
      created_by: { type: Sequelize.UUID, allowNull: true },
      updated_by: { type: Sequelize.UUID, allowNull: true },
    };
    const fk = (_table, name, fields, target, onDelete = 'NO ACTION') => ({
      type: 'foreign key',
      name,
      fields,
      references: { table: target, fields: ['business_id', 'id'] },
      onUpdate: 'NO ACTION',
      onDelete,
    });

    await queryInterface.sequelize.transaction(async (transaction) => {
      // ---------------------------------------------------------------- order header
      await queryInterface.addColumn(order, 'customer_po_ref', {
        type: Sequelize.STRING(50),
        allowNull: true,
        comment: "Buyer's purchase order number (CUSTOMER PO REF)",
      }, { transaction });
      await queryInterface.addColumn(order, 'customer_po_date', {
        type: Sequelize.DATEONLY,
        allowNull: true,
        comment: "Date of the buyer's purchase order",
      }, { transaction });

      // ---------------------------------------------------------------- tier pricing
      await queryInterface.createTable(tier, {
        business_id: business,
        id,
        item_master_id: { type: Sequelize.UUID, allowNull: false },
        tier_no: { type: Sequelize.SMALLINT, allowNull: false, comment: 'T1, T2, … in ascending min_qty' },
        min_qty: { type: Sequelize.DECIMAL(18, 3), allowNull: false, comment: 'Tier applies when line qty >= min_qty' },
        price_basis: { type: Sequelize.TEXT, allowNull: false, comment: 'sale_rate | markdown_pct' },
        sale_rate: { type: Sequelize.DECIMAL(18, 2), allowNull: true, comment: 'Fixed rate (price_basis = sale_rate)' },
        markdown_pct: { type: Sequelize.DECIMAL(7, 4), allowNull: true, comment: '% off MRP (price_basis = markdown_pct)' },
        ...audit,
      }, { transaction });
      await queryInterface.addConstraint(tier, { ...fk(tier, 'item_price_tier_item_master_id_fkey', ['business_id', 'item_master_id'], { schema: 'inventorymgmt', tableName: 'item_master' }, 'CASCADE'), transaction });
      await queryInterface.addConstraint(tier, { type: 'unique', name: 'item_price_tier_min_qty_key', fields: ['business_id', 'item_master_id', 'min_qty'], transaction });
      await queryInterface.addConstraint(tier, { type: 'unique', name: 'item_price_tier_no_key', fields: ['business_id', 'item_master_id', 'tier_no'], transaction });
      await queryInterface.addConstraint(tier, { type: 'check', name: 'item_price_tier_basis_check', fields: ['price_basis'], where: { price_basis: ['sale_rate', 'markdown_pct'] }, transaction });
      await queryInterface.addConstraint(tier, {
        type: 'check',
        name: 'item_price_tier_values_check',
        fields: ['min_qty'],
        where: {
          [Op.and]: [
            { min_qty: { [Op.gt]: 0 } },
            {
              [Op.or]: [
                { price_basis: 'sale_rate', sale_rate: { [Op.ne]: null, [Op.gt]: 0 } },
                { price_basis: 'markdown_pct', markdown_pct: { [Op.ne]: null, [Op.gte]: 0, [Op.lt]: 100 } },
              ],
            },
          ],
        },
        transaction,
      });

      // ---------------------------------------------------------------- advances
      await queryInterface.createTable(advance, {
        business_id: business,
        id,
        sales_order_register_id: { type: Sequelize.UUID, allowNull: false },
        customer_master_id: { type: Sequelize.UUID, allowNull: false },
        location_master_id: { type: Sequelize.UUID, allowNull: false },
        financial_year_id: { type: Sequelize.UUID, allowNull: false },
        receipt_no: { type: Sequelize.STRING(30), allowNull: false, comment: 'ADV/<FY>/<n>' },
        receipt_date: { type: Sequelize.DATEONLY, allowNull: false },
        mode_of_payment_id: { type: Sequelize.UUID, allowNull: false },
        mop_account_id: { type: Sequelize.UUID, allowNull: true },
        amount: { type: Sequelize.DECIMAL(18, 2), allowNull: false },
        adjusted_amount: { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: '0', comment: 'Consumed by bills of the order' },
        reference_no: { type: Sequelize.STRING(50), allowNull: true, comment: 'UPI / card / cheque reference' },
        counter_master_id: { type: Sequelize.UUID, allowNull: true },
        cashier_shift_id: { type: Sequelize.UUID, allowNull: true, comment: 'Shift the money was taken in' },
        status: { type: Sequelize.TEXT, allowNull: false, defaultValue: 'received', comment: 'received | adjusted | refunded' },
        refunded_amount: { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: '0' },
        refund_shift_id: { type: Sequelize.UUID, allowNull: true, comment: 'Shift the refund was paid out of' },
        refunded_at: { type: Sequelize.DATE, allowNull: true },
        refunded_by: { type: Sequelize.UUID, allowNull: true },
        refund_reason: { type: Sequelize.TEXT, allowNull: true },
        comments: { type: Sequelize.TEXT, allowNull: true },
        ...audit,
      }, { transaction });

      const advFks = [
        ['sales_order_advance_order_fkey', ['business_id', 'sales_order_register_id'], order],
        ['sales_order_advance_customer_fkey', ['business_id', 'customer_master_id'], { schema: 'customermgmt', tableName: 'customer_master' }],
        ['sales_order_advance_location_fkey', ['business_id', 'location_master_id'], { schema: 'mastercreations', tableName: 'location_master' }],
        ['sales_order_advance_year_fkey', ['business_id', 'financial_year_id'], { schema: 'accounts', tableName: 'financial_year' }],
        ['sales_order_advance_mop_fkey', ['business_id', 'mode_of_payment_id'], { schema: 'accounts', tableName: 'mode_of_payment' }],
        ['sales_order_advance_shift_fkey', ['business_id', 'cashier_shift_id'], { schema: 'salesmgmt', tableName: 'cashier_shift' }],
        ['sales_order_advance_refund_shift_fkey', ['business_id', 'refund_shift_id'], { schema: 'salesmgmt', tableName: 'cashier_shift' }],
      ];

      for (const [name, fields, target] of advFks) await queryInterface.addConstraint(advance, { ...fk(advance, name, fields, target), transaction });

      await queryInterface.addConstraint(advance, { type: 'unique', name: 'sales_order_advance_receipt_no_key', fields: ['business_id', 'receipt_no'], transaction });
      await queryInterface.addConstraint(advance, { type: 'check', name: 'sales_order_advance_status_check', fields: ['status'], where: { status: ['received', 'adjusted', 'refunded'] }, transaction });
      // adjusted + refunded <= amount is kept by the service under a row lock (a CHECK cannot compare columns without raw SQL).
      await queryInterface.addConstraint(advance, {
        type: 'check',
        name: 'sales_order_advance_amounts_check',
        fields: ['amount'],
        where: { amount: { [Op.gt]: 0 }, adjusted_amount: { [Op.gte]: 0 }, refunded_amount: { [Op.gte]: 0 } },
        transaction,
      });
      await queryInterface.addIndex(advance, { name: 'sales_order_advance_order_idx', fields: ['business_id', 'sales_order_register_id'], transaction });
      await queryInterface.addIndex(advance, { name: 'sales_order_advance_shift_idx', fields: ['business_id', 'cashier_shift_id'], transaction });

      // ---------------------------------------------------------------- bill payment rows consuming an advance
      await queryInterface.addColumn(mop, 'sales_order_advance_id', {
        type: Sequelize.UUID,
        allowNull: true,
        comment: 'Advance adjusted by this payment row (money was received earlier, in the advance shift)',
      }, { transaction });
      await queryInterface.addConstraint(mop, { ...fk(mop, 'sales_register_mop_advance_fkey', ['business_id', 'sales_order_advance_id'], advance), transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn(mop, 'sales_order_advance_id', { transaction });
      await queryInterface.dropTable(advance, { transaction });
      await queryInterface.dropTable(tier, { transaction });
      await queryInterface.removeColumn(order, 'customer_po_date', { transaction });
      await queryInterface.removeColumn(order, 'customer_po_ref', { transaction });
    });
  },
};
