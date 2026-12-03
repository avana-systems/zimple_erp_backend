'use strict';

/** main.central_data_currency */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      INSERT INTO main.central_data_currency (currency_code, currency_name, currency_symbol, currency_minor_units) VALUES
        ('INR', 'Indian Rupee', '₹', 2),
        ('USD', 'US Dollar', '$', 2),
        ('AED', 'UAE Dirham', 'د.إ', 2),
        ('EUR', 'Euro', '€', 2),
        ('GBP', 'Pound Sterling', '£', 2)
      ON CONFLICT (currency_code) DO UPDATE SET currency_name = EXCLUDED.currency_name, currency_symbol = EXCLUDED.currency_symbol;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM main.central_data_currency WHERE currency_code IN ('INR','USD','AED','EUR','GBP')
         AND currency_code NOT IN (SELECT currency_code FROM mastercreations.business_master)
         AND currency_code NOT IN (SELECT currency_code FROM main.central_data_plan);`,
    );
  },
};
