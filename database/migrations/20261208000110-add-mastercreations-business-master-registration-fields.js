'use strict';

/** mastercreations.business_master — Business Details screen: industry / category and POS counter range. */
const table = { schema: 'mastercreations', tableName: 'business_master' };

const INDUSTRIES = [
  'fmcg_wholesale_grocery', 'supermarket_retail', 'pharmacy', 'apparel_footwear', 'electronics_appliances',
  'hardware_building', 'restaurant_food', 'bakery_sweets', 'stationery_books', 'jewellery', 'auto_parts',
  'distribution', 'manufacturing', 'other',
];
const COUNTER_RANGES = ['1', '2_5', '6_10', '11_plus'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(table, 'industry_category', { type: Sequelize.TEXT, allowNull: true }, { transaction });
      await queryInterface.addColumn(
        table,
        'pos_counter_range',
        { type: Sequelize.TEXT, allowNull: true, comment: 'POS billing counters / outlets the owner expects (1, 2_5, 6_10, 11_plus)' },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'business_master_industry_category_check',
        fields: ['industry_category'],
        where: { industry_category: INDUSTRIES },
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'business_master_pos_counter_range_check',
        fields: ['pos_counter_range'],
        where: { pos_counter_range: COUNTER_RANGES },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn(table, 'pos_counter_range', { transaction });
      await queryInterface.removeColumn(table, 'industry_category', { transaction });
    });
  },
};
