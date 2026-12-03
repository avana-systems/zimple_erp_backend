'use strict';

/** main.central_data_nature_of_group — Natures of account groups. */
const COLUMNS = ["nog_code", "nog_name", "nog_symbol", "nog_operator"];
const ROWS = [[1, "Assets", "Dr", "+"], [2, "Liabilities", "Cr", "-"], [3, "Income", "Cr", "+"], [4, "Expenses", "Dr", "-"]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_nature_of_group (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (nog_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_nature_of_group' }, { nog_code: ROWS.map((r) => r[0]) });
  },
};
