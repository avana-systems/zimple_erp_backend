'use strict';

/** main.central_data_sales_type — Starter sales types. */
const COLUMNS = ["sales_type_code", "sales_type_name", "sales_type_symbol", "purpose"];
const ROWS = [[1, "Retail", "RET", "Walk-in counter sales (B2C)"], [2, "Wholesale", "WHL", "Bulk sales at wholesale rates"], [3, "B2B", "B2B", "Sales to GST-registered businesses"], [4, "Online", "ONL", "Orders taken online / by phone for delivery"]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_sales_type (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (sales_type_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_sales_type' }, { sales_type_code: ROWS.map((r) => r[0]) });
  },
};
