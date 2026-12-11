'use strict';

/**
 * purchasemgmt.purchase_invoice_register — fields of the LokaERP Purchase Invoice entry screen:
 *  - purchase_entry_no: our own bill number ("BILL NO: PINV/24-25/0894"), next to the supplier's purchase_invoice_no.
 *  - payment_mode + reference: "Payment / Credit Terms" (Credit, Bank / NEFT, Cheque, Advance Adj.).
 *    supplier_payment_id is the payment recorded on posting for bank / cheque bills.
 *  - E-way bill / e-invoice (IRN) details printed on the supplier's bill.
 *  - itc_*: "GSTR-2B ITC Match" status of the bill.
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_invoice_register' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (column, spec) => queryInterface.addColumn(table, column, spec, { transaction });

      await add('purchase_entry_no', { type: Sequelize.STRING(30), allowNull: true, comment: 'Our bill number, e.g. PINV/2026-27/00001' });
      await add('payment_mode', { type: Sequelize.TEXT, allowNull: false, defaultValue: 'credit' });
      await add('mode_of_payment_id', { type: Sequelize.UUID, allowNull: true, comment: 'Bank / cheque mode used for the payment recorded on posting' });
      await add('payment_reference_no', { type: Sequelize.STRING(50), allowNull: true, comment: 'NEFT UTR / cheque number' });
      await add('cheque_date', { type: Sequelize.DATEONLY, allowNull: true });
      await add('supplier_payment_id', { type: Sequelize.UUID, allowNull: true, comment: 'Payment recorded when a bank / cheque bill was posted' });
      await add('eway_bill_no', { type: Sequelize.STRING(12), allowNull: true });
      await add('eway_bill_date', { type: Sequelize.DATEONLY, allowNull: true });
      await add('supplier_irn', { type: Sequelize.STRING(64), allowNull: true, comment: "Supplier's e-invoice IRN" });
      await add('supplier_ack_no', { type: Sequelize.STRING(20), allowNull: true });
      await add('vehicle_no', { type: Sequelize.STRING(15), allowNull: true });
      await add('transporter_name', { type: Sequelize.STRING(100), allowNull: true });
      await add('itc_status', { type: Sequelize.TEXT, allowNull: false, defaultValue: 'pending' });
      await add('itc_checked_at', { type: Sequelize.DATE, allowNull: true });
      await add('itc_remarks', { type: Sequelize.TEXT, allowNull: true });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_invoice_register_payment_mode_check',
        fields: ['payment_mode'],
        where: { payment_mode: ['credit', 'bank', 'cheque', 'advance_adjust'] },
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_invoice_register_itc_status_check',
        fields: ['itc_status'],
        where: { itc_status: ['pending', 'matched', 'mismatch', 'not_in_2b', 'not_applicable'] },
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_supplier_payment_id_fkey',
        fields: ['business_id', 'supplier_payment_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'supplier_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_mode_of_payment_id_fkey',
        fields: ['business_id', 'mode_of_payment_id'],
        references: { table: { schema: 'accounts', tableName: 'mode_of_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      // Number the invoices entered before this column existed, per business and financial year, in entry order.
      await queryInterface.sequelize.query(
        `UPDATE purchasemgmt.purchase_invoice_register i
            SET purchase_entry_no = 'PINV/' || i.financial_year || '/' || lpad(n.seq::text, 5, '0')
           FROM (SELECT business_id, id, row_number() OVER (PARTITION BY business_id, financial_year_id ORDER BY purchase_invoice_register_code) AS seq
                   FROM purchasemgmt.purchase_invoice_register) n
          WHERE n.business_id = i.business_id AND n.id = i.id`,
        { transaction },
      );

      await queryInterface.addIndex(table, {
        name: 'purchase_invoice_register_entry_no_uq',
        unique: true,
        fields: ['business_id', 'purchase_entry_no'],
        where: { purchase_entry_no: { [Sequelize.Op.ne]: null } },
        transaction,
      });
      await queryInterface.addIndex(table, { name: 'purchase_invoice_register_itc_status_idx', fields: ['business_id', 'itc_status'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(table, 'purchase_invoice_register_itc_status_idx', { transaction });
      await queryInterface.removeIndex(table, 'purchase_invoice_register_entry_no_uq', { transaction });

      for (const name of [
        'purchase_invoice_register_mode_of_payment_id_fkey',
        'purchase_invoice_register_supplier_payment_id_fkey',
        'purchase_invoice_register_itc_status_check',
        'purchase_invoice_register_payment_mode_check',
      ]) {
        await queryInterface.removeConstraint(table, name, { transaction });
      }
      for (const column of [
        'itc_remarks', 'itc_checked_at', 'itc_status', 'transporter_name', 'vehicle_no', 'supplier_ack_no', 'supplier_irn',
        'eway_bill_date', 'eway_bill_no', 'supplier_payment_id', 'cheque_date', 'payment_reference_no', 'mode_of_payment_id',
        'payment_mode', 'purchase_entry_no',
      ]) {
        await queryInterface.removeColumn(table, column, { transaction });
      }
    });
  },
};
