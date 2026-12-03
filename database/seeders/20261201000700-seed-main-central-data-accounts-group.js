'use strict';

/** main.central_data_accounts_group — Starter account groups; suppliers go in Sundry Creditors (key sundry_creditors). */
const COLUMNS = ["acc_grp_code", "acc_grp_name", "acc_grp_key", "nog_code"];
const ROWS = [[1, "Capital Account", "capital_account", 2], [2, "Current Liabilities", "current_liabilities", 2], [3, "Sundry Creditors", "sundry_creditors", 2], [4, "Duties & Taxes", "duties_taxes", 2], [5, "Loans (Liability)", "loans_liability", 2], [6, "Fixed Assets", "fixed_assets", 1], [7, "Current Assets", "current_assets", 1], [8, "Sundry Debtors", "sundry_debtors", 1], [9, "Cash-in-Hand", "cash_in_hand", 1], [10, "Bank Accounts", "bank_accounts", 1], [11, "Stock-in-Hand", "stock_in_hand", 1], [12, "Sales Accounts", "sales_accounts", 3], [13, "Direct Incomes", "direct_incomes", 3], [14, "Indirect Incomes", "indirect_incomes", 3], [15, "Purchase Accounts", "purchase_accounts", 4], [16, "Direct Expenses", "direct_expenses", 4], [17, "Indirect Expenses", "indirect_expenses", 4]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_accounts_group (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (acc_grp_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_accounts_group' }, { acc_grp_code: ROWS.map((r) => r[0]) });
  },
};
