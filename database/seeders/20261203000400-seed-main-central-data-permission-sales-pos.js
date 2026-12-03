'use strict';

/**
 * main.central_data_permission — Sales & POS, customer, and the remaining purchase / inventory permission codes.
 * A separate file so databases that already ran the first permission seeder receive these codes too.
 */
const PERMISSIONS = [
  ['customermgmt.customer.view', 'customermgmt', 'view', 'View and search customers'],
  ['customermgmt.customer.manage', 'customermgmt', 'manage', 'Create and edit customers'],
  ['salesmgmt.master.view', 'salesmgmt', 'view', 'View sales types, return reasons, payment modes, counters, agents and settings'],
  ['salesmgmt.master.manage', 'salesmgmt', 'manage', 'Manage sales types, return reasons, payment modes, counters, agents and settings'],
  ['salesmgmt.bill.view', 'salesmgmt', 'view', 'View sales bills and the sales register'],
  ['salesmgmt.bill.create', 'salesmgmt', 'create', 'Bill at the POS, hold bills, collect payments'],
  ['salesmgmt.bill.cancel', 'salesmgmt', 'cancel', 'Void (cancel) sales bills'],
  ['salesmgmt.discount.override', 'salesmgmt', 'override', 'Give discounts above the configured limit'],
  ['salesmgmt.return.view', 'salesmgmt', 'view', 'View sales returns and refunds'],
  ['salesmgmt.return.manage', 'salesmgmt', 'manage', 'Take sales returns and pay refunds'],
  ['salesmgmt.quotation.view', 'salesmgmt', 'view', 'View quotations'],
  ['salesmgmt.quotation.manage', 'salesmgmt', 'manage', 'Create, post, convert and cancel quotations'],
  ['salesmgmt.order.view', 'salesmgmt', 'view', 'View sales orders'],
  ['salesmgmt.order.manage', 'salesmgmt', 'manage', 'Create, post, convert and cancel sales orders'],
  ['salesmgmt.proforma.view', 'salesmgmt', 'view', 'View proforma invoices'],
  ['salesmgmt.proforma.manage', 'salesmgmt', 'manage', 'Create, post, convert and cancel proforma invoices'],
  ['salesmgmt.challan.view', 'salesmgmt', 'view', 'View delivery challans'],
  ['salesmgmt.challan.manage', 'salesmgmt', 'manage', 'Create, post and cancel delivery challans'],
  ['salesmgmt.shift.manage', 'salesmgmt', 'manage', 'Open and close cashier shifts, cash in/out, tender declaration'],
  ['salesmgmt.day_end.manage', 'salesmgmt', 'manage', 'Close and reopen business days'],
  ['salesmgmt.report.view', 'salesmgmt', 'view', 'View day-end and sales reports'],
  ['salesmgmt.credit_note.view', 'salesmgmt', 'view', 'View credit notes'],
  ['salesmgmt.credit_note.manage', 'salesmgmt', 'manage', 'Issue and cancel credit notes'],
  ['salesmgmt.commission.view', 'salesmgmt', 'view', 'View sales agent commissions'],
  ['salesmgmt.commission.manage', 'salesmgmt', 'manage', 'Mark sales agent commissions paid'],
  ['purchasemgmt.challan_return.view', 'purchasemgmt', 'view', 'View receipt note returns'],
  ['purchasemgmt.challan_return.manage', 'purchasemgmt', 'manage', 'Create, post and cancel receipt note returns'],
  ['purchasemgmt.requisition.view', 'purchasemgmt', 'view', 'View purchase requisitions'],
  ['purchasemgmt.requisition.manage', 'purchasemgmt', 'manage', 'Raise, submit and convert purchase requisitions'],
  ['purchasemgmt.quotation.view', 'purchasemgmt', 'view', 'View and compare supplier quotations'],
  ['purchasemgmt.quotation.manage', 'purchasemgmt', 'manage', 'Record and select supplier quotations'],
  ['purchasemgmt.approval.manage', 'purchasemgmt', 'manage', 'Approve or reject purchase documents; manage approval rules'],
  ['purchasemgmt.formula.manage', 'purchasemgmt', 'manage', 'Manage purchase pricing formulas'],
  ['purchasemgmt.payment.view', 'purchasemgmt', 'view', 'View supplier payments, statements and price history'],
  ['purchasemgmt.payment.manage', 'purchasemgmt', 'manage', 'Record supplier payments and reconcile statements'],
  ['purchasemgmt.reorder.view', 'purchasemgmt', 'view', 'View reorder suggestions'],
  ['purchasemgmt.community.manage', 'purchasemgmt', 'manage', 'Share bills and import community bills'],
  ['inventorymgmt.transfer.manage', 'inventorymgmt', 'manage', 'Create, dispatch and receive stock transfers'],
  ['inventorymgmt.production.manage', 'inventorymgmt', 'manage', 'Manage BOMs and post production vouchers'],
  ['inventorymgmt.voucher.manage', 'inventorymgmt', 'manage', 'Post consumption, wastage, theft and material vouchers'],
  ['inventorymgmt.quarantine.manage', 'inventorymgmt', 'manage', 'Quarantine, release and write off damaged stock'],
  ['inventorymgmt.bin.manage', 'inventorymgmt', 'manage', 'Manage bins and item bin assignments'],
  ['inventorymgmt.label.manage', 'inventorymgmt', 'manage', 'Design barcode label templates'],
  ['inventorymgmt.reservation.manage', 'inventorymgmt', 'manage', 'Reserve and release stock'],
  ['inventorymgmt.valuation.view', 'inventorymgmt', 'view', 'View stock valuation and consignment stock'],
];

module.exports = {
  async up(queryInterface) {
    const values = PERMISSIONS.map((_, i) => `($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`).join(',');

    await queryInterface.sequelize.query(
      `INSERT INTO main.central_data_permission (permission_code, permission_module, permission_action, permission_description)
       VALUES ${values}
       ON CONFLICT (permission_code) DO UPDATE SET permission_module = EXCLUDED.permission_module,
         permission_action = EXCLUDED.permission_action, permission_description = EXCLUDED.permission_description;`,
      { bind: PERMISSIONS.flat() },
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM main.central_data_permission WHERE permission_code = ANY($1)
         AND permission_code NOT IN (SELECT permission_code FROM mastercreations.role_permission);`,
      { bind: [PERMISSIONS.map((p) => p[0])] },
    );
  },
};
