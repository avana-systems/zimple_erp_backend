'use strict';

/**
 * New Proforma Invoice screen:
 * - salesmgmt.sales_proforma_register.advance_request_pct — "Advance 50%": share of the PI total asked as advance.
 *   NULL = the full total. The register's "Advance Paid" means paid ≥ the requested advance.
 * - accounts.mode_of_payment bank details — "Bank Details & UPI QR printed on Proforma PDF": the bank account a customer
 *   pays into (bank type). mop_print_on_documents picks which bank / UPI mode is printed on PIs.
 * - customermgmt.customer_notification_log: notification_type 'proforma' ("Save & Send PI"); TEXT column, no constraint.
 */
const proforma = { schema: 'salesmgmt', tableName: 'sales_proforma_register' };
const mop = { schema: 'accounts', tableName: 'mode_of_payment' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(proforma, 'advance_request_pct', {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: true,
        comment: 'Advance asked, % of the PI total (NULL = full amount)',
      }, { transaction });
      await queryInterface.addConstraint(proforma, {
        type: 'check',
        name: 'sales_proforma_register_advance_request_pct_check',
        fields: ['advance_request_pct'],
        where: { [Op.or]: [{ advance_request_pct: null }, { [Op.and]: [{ advance_request_pct: { [Op.gt]: 0 } }, { advance_request_pct: { [Op.lte]: 100 } }] }] },
        transaction,
      });

      const add = (column, spec) => queryInterface.addColumn(mop, column, spec, { transaction });

      await add('mop_bank_name', { type: Sequelize.STRING(100), allowNull: true, comment: 'Bank name (bank type), printed on documents' });
      await add('mop_bank_account_name', { type: Sequelize.STRING(120), allowNull: true, comment: 'Account holder name' });
      await add('mop_bank_account_no', { type: Sequelize.STRING(34), allowNull: true, comment: 'Account number' });
      await add('mop_bank_ifsc', { type: Sequelize.STRING(11), allowNull: true, comment: 'IFSC code' });
      await add('mop_bank_branch', { type: Sequelize.STRING(100), allowNull: true, comment: 'Branch' });
      await add('mop_print_on_documents', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        comment: 'Print these bank / UPI details on proformas (else the first bank / UPI mode with details)',
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const column of ['mop_print_on_documents', 'mop_bank_branch', 'mop_bank_ifsc', 'mop_bank_account_no', 'mop_bank_account_name', 'mop_bank_name']) {
        await queryInterface.removeColumn(mop, column, { transaction });
      }
      await queryInterface.removeConstraint(proforma, 'sales_proforma_register_advance_request_pct_check', { transaction });
      await queryInterface.removeColumn(proforma, 'advance_request_pct', { transaction });
    });
  },
};
