'use strict';

/** main.central_data_stock_manipulation_type — Starter stock adjustment reasons. */
const COLUMNS = ["stock_manipulation_code", "stock_manipulation_type", "stock_manipulation_operator"];
const ROWS = [[1, "Damage", "-"], [2, "Expiry", "-"], [3, "Theft / Loss", "-"], [4, "Internal Use", "-"], [5, "Sample / Free Issue", "-"], [6, "Excess Found", "+"], [7, "Free Stock Received", "+"]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_stock_manipulation_type (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (stock_manipulation_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_stock_manipulation_type' }, { stock_manipulation_code: ROWS.map((r) => r[0]) });
  },
};
