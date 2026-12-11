'use strict';

/**
 * POS Counter screen fields on the sales bill.
 *
 * sales_register
 *   - "+ B2B GSTIN" / "Delivery / Billing Address": customer_state_code, billing_address, shipping_address (snapshots).
 *   - "Scheme & Bill Discount" / "Apply Coupon": scheme_discount_total, coupon_discount, sales_coupon_id, coupon_code.
 *     Bill-level discounts are now spread over the lines before GST (sales_register_details.bill_discount_amount),
 *     so other_discounts is the bill + coupon share already inside the line values, not subtracted again.
 *   - "E-Invoice Synced": einvoice_status, irn, irn_ack_no, irn_ack_date, signed_qr_code, eway_bill_no, eway_bill_date.
 * sales_register_details
 *   - scheme_discount_amount, sales_scheme_id, scheme_label, bill_discount_amount (all inside discount_amount).
 */
const bill = { schema: 'salesmgmt', tableName: 'sales_register' };
const line = { schema: 'salesmgmt', tableName: 'sales_register_details' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (table, name, spec) => queryInterface.addColumn(table, name, spec, { transaction });

      await add(bill, 'customer_state_code', { type: Sequelize.STRING(2), allowNull: true, comment: 'Buyer state (from GSTIN or customer master)' });
      await add(bill, 'billing_address', { type: Sequelize.TEXT, allowNull: true });
      await add(bill, 'shipping_address', { type: Sequelize.TEXT, allowNull: true });
      await add(bill, 'scheme_discount_total', { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: 0, comment: 'Item schemes (inside discount_total)' });
      await add(bill, 'coupon_discount', { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: 0, comment: 'Coupon share (inside other_discounts)' });
      await add(bill, 'sales_coupon_id', { type: Sequelize.UUID, allowNull: true });
      await add(bill, 'coupon_code', { type: Sequelize.STRING(30), allowNull: true });
      await add(bill, 'einvoice_status', {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'not_applicable',
        comment: 'not_applicable | pending | generated | failed | cancelled',
      });
      await add(bill, 'irn', { type: Sequelize.STRING(64), allowNull: true });
      await add(bill, 'irn_ack_no', { type: Sequelize.STRING(20), allowNull: true });
      await add(bill, 'irn_ack_date', { type: Sequelize.DATE, allowNull: true });
      await add(bill, 'signed_qr_code', { type: Sequelize.TEXT, allowNull: true });
      await add(bill, 'eway_bill_no', { type: Sequelize.STRING(20), allowNull: true });
      await add(bill, 'eway_bill_date', { type: Sequelize.DATE, allowNull: true });

      await queryInterface.addConstraint(bill, {
        type: 'foreign key',
        name: 'sales_register_sales_coupon_id_fkey',
        fields: ['business_id', 'sales_coupon_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_coupon' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(bill, {
        type: 'check',
        name: 'sales_register_einvoice_status_check',
        fields: ['einvoice_status'],
        where: { einvoice_status: ['not_applicable', 'pending', 'generated', 'failed', 'cancelled'] },
        transaction,
      });
      await queryInterface.addIndex(bill, {
        name: 'sales_register_coupon_idx',
        fields: ['business_id', 'sales_coupon_id', 'customer_master_id'],
        where: { sales_coupon_id: { [Sequelize.Op.ne]: null } },
        transaction,
      });
      await queryInterface.addIndex(bill, {
        name: 'sales_register_einvoice_pending_idx',
        fields: ['business_id', 'location_master_id'],
        where: { einvoice_status: ['pending', 'failed'] },
        transaction,
      });

      await add(line, 'scheme_discount_amount', { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: 0 });
      await add(line, 'sales_scheme_id', { type: Sequelize.UUID, allowNull: true });
      await add(line, 'scheme_label', { type: Sequelize.STRING(60), allowNull: true });
      await add(line, 'bill_discount_amount', { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: 0, comment: 'Share of the bill discount + coupon' });
      await queryInterface.addConstraint(line, {
        type: 'foreign key',
        name: 'sales_register_details_sales_scheme_id_fkey',
        fields: ['business_id', 'sales_scheme_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_scheme' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(line, 'sales_register_details_sales_scheme_id_fkey', { transaction });
      for (const c of ['bill_discount_amount', 'scheme_label', 'sales_scheme_id', 'scheme_discount_amount']) await queryInterface.removeColumn(line, c, { transaction });

      await queryInterface.removeIndex(bill, 'sales_register_einvoice_pending_idx', { transaction });
      await queryInterface.removeIndex(bill, 'sales_register_coupon_idx', { transaction });
      await queryInterface.removeConstraint(bill, 'sales_register_einvoice_status_check', { transaction });
      await queryInterface.removeConstraint(bill, 'sales_register_sales_coupon_id_fkey', { transaction });
      for (const c of [
        'eway_bill_date', 'eway_bill_no', 'signed_qr_code', 'irn_ack_date', 'irn_ack_no', 'irn', 'einvoice_status',
        'coupon_code', 'sales_coupon_id', 'coupon_discount', 'scheme_discount_total', 'shipping_address', 'billing_address', 'customer_state_code',
      ]) {
        await queryInterface.removeColumn(bill, c, { transaction });
      }
    });
  },
};
