'use strict';

/** main.central_data_item_type — Starter item types. */
const COLUMNS = ["item_type_code", "item_type_name", "item_type_symbol", "is_stock_tracked"];
const ROWS = [[1, "Finished Goods", "FG", true], [2, "Raw Material", "RM", true], [3, "Consumable", "CN", true], [4, "Service", "SV", false]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_item_type (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (item_type_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_item_type' }, { item_type_code: ROWS.map((r) => r[0]) });
  },
};
