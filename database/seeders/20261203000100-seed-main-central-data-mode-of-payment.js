'use strict';

/** main.central_data_mode_of_payment — Starter payment modes. */
const COLUMNS = ["mop_code", "mop_name", "mop_type", "mop_commission_rate"];
const ROWS = [[1, "Cash", "cash", "0"], [2, "Card", "card", "1.5"], [3, "UPI", "upi", "0"], [4, "Wallet", "wallet", "0"], [5, "Bank Transfer", "bank", "0"], [6, "Credit Note", "credit_note", "0"], [7, "Credit (On Account)", "credit", "0"]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_mode_of_payment (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (mop_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_mode_of_payment' }, { mop_code: ROWS.map((r) => r[0]) });
  },
};
