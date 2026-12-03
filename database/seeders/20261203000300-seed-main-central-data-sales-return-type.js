'use strict';

/** main.central_data_sales_return_type — Starter return reasons. */
const COLUMNS = ["sales_return_type_code", "sales_return_type_name", "sales_return_type_symbol", "purpose", "restock_default"];
const ROWS = [[1, "Customer Changed Mind", "CCM", "Unused goods returned", true], [2, "Wrong Item Billed", "WIB", "Billing mistake", true], [3, "Damaged / Defective", "DMG", "Goes to quarantine, not back to the shelf", false], [4, "Expired", "EXP", "Expired goods returned", false], [5, "Size / Fit Exchange", "EXC", "Exchange for another variant", true]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_sales_return_type (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (sales_return_type_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_sales_return_type' }, { sales_return_type_code: ROWS.map((r) => r[0]) });
  },
};
