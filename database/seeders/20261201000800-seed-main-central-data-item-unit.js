'use strict';

/** main.central_data_item_unit — Starter units with GST UQC codes. */
const COLUMNS = ["item_unit_code", "item_unit_name", "item_unit_uqc_code", "item_unit_quantity_type", "item_unit_decimals"];
const ROWS = [[1, "Numbers", "NOS", "count", 0], [2, "Pieces", "PCS", "count", 0], [3, "Kilograms", "KGS", "weight", 3], [4, "Grams", "GMS", "weight", 0], [5, "Litres", "LTR", "volume", 3], [6, "Millilitres", "MLT", "volume", 0], [7, "Box", "BOX", "count", 0], [8, "Packs", "PAC", "count", 0], [9, "Dozens", "DOZ", "count", 0], [10, "Metres", "MTR", "length", 2], [11, "Bottles", "BTL", "count", 0], [12, "Cartons", "CTN", "count", 0]];

module.exports = {
  async up(queryInterface) {
    for (const row of ROWS) {
      const params = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
      const updates = COLUMNS.slice(1).map((col) => `${col} = EXCLUDED.${col}`).join(', ');

      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_item_unit (${COLUMNS.join(', ')}) VALUES (${params})
         ON CONFLICT (item_unit_code) DO UPDATE SET ${updates};`,
        { bind: row },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_item_unit' }, { item_unit_code: ROWS.map((r) => r[0]) });
  },
};
