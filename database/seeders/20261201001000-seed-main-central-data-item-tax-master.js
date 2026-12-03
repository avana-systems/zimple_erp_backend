'use strict';

/** main.central_data_item_tax_master — GST slabs in force from 22 Sep 2025 (active); old 12% / 28% slabs kept inactive for legacy items. */
const COLUMNS = ["item_tax_code", "item_tax_name", "item_tax_symbol", "item_tax_rate", "item_cess_rate", "is_active"];
const ROWS = [[1, "GST Nil / Exempt", "GST0", 0, 0, true], [2, "GST 0.25%", "GST0.25", 0.25, 0, true], [3, "GST 3%", "GST3", 3, 0, true], [4, "GST 5%", "GST5", 5, 0, true], [5, "GST 18%", "GST18", 18, 0, true], [6, "GST 40%", "GST40", 40, 0, true], [7, "GST 12% (before 22 Sep 2025)", "GST12", 12, 0, false], [8, "GST 28% (before 22 Sep 2025)", "GST28", 28, 0, false]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_item_tax_master (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (item_tax_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_item_tax_master' }, { item_tax_code: ROWS.map((r) => r[0]) });
  },
};
