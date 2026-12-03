'use strict';

/**
 * main.central_data_location_type — starter location types copied into every new business
 * (LOKA template_location_type: Retail, Warehouse, Head office, Franchise, Processing unit).
 */
const TYPES = [
  // code, name, purpose, sale, purchase, stock, production
  [1, 'Retail Store', 'Sells to customers from a counter', true, true, true, false],
  [2, 'Warehouse', 'Holds and moves stock; no sales', false, true, true, false],
  [3, 'Head Office', 'Administration and accounts', false, true, false, false],
  [4, 'Franchise', 'Franchise outlet operating under the brand', true, true, true, false],
  [5, 'Processing Unit', 'Repacks or produces items', false, true, true, true],
];

module.exports = {
  async up(queryInterface) {
    for (const [code, name, purpose, sale, purchase, stock, production] of TYPES) {
      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_location_type
           (location_type_code, location_type_name, purpose, is_sale_permitted, is_purchase_permitted,
            is_stock_permitted, is_production_permitted)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (location_type_code) DO UPDATE SET location_type_name = EXCLUDED.location_type_name,
           purpose = EXCLUDED.purpose, is_sale_permitted = EXCLUDED.is_sale_permitted,
           is_purchase_permitted = EXCLUDED.is_purchase_permitted, is_stock_permitted = EXCLUDED.is_stock_permitted,
           is_production_permitted = EXCLUDED.is_production_permitted;`,
        { bind: [code, name, purpose, sale, purchase, stock, production] },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete(
      { schema: 'main', tableName: 'central_data_location_type' },
      { location_type_code: TYPES.map((t) => t[0]) },
    );
  },
};
