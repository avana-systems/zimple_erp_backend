'use strict';

/**
 * POS schemes and coupons of the LokaERP POS Counter screen ("Scheme: Buy 2 Save ₹6", "Promo applied: Buy 2 @ ₹50",
 * "Scheme & Bill Discount", "Apply Coupon").
 *
 * - salesmgmt.sales_scheme: an automatic promotion. scheme_type
 *     multi_buy      every buy_qty units of an item: fixed_price (set costs benefit_value), amount_off or percent_off per set
 *     buy_x_get_y    buy buy_qty, get get_qty free (benefit_type free) or at percent_off; same item, or the 'get' targets
 *     item_discount  amount_off / percent_off per unit or fixed_price per unit once qty >= buy_qty (default 1)
 *     bill_discount  amount_off / percent_off on the bill once it reaches min_bill_amount
 * - salesmgmt.sales_scheme_target: which items a scheme covers (item / category / group / sub_group / brand);
 *   none = every item. applies_to 'get' = the free items of a buy_x_get_y.
 * - salesmgmt.sales_coupon: a code typed at the counter. Usage is counted from posted bills
 *   (sales_register.sales_coupon_id), so a void gives the use back.
 */
const schemeTable = { schema: 'salesmgmt', tableName: 'sales_scheme' };
const targetTable = { schema: 'salesmgmt', tableName: 'sales_scheme_target' };
const couponTable = { schema: 'salesmgmt', tableName: 'sales_coupon' };

const businessId = (Sequelize) => ({
  type: Sequelize.UUID,
  allowNull: false,
  primaryKey: true,
  references: { model: { schema: 'mastercreations', tableName: 'business_master' }, key: 'id' },
  onUpdate: 'NO ACTION',
  onDelete: 'NO ACTION',
});

const audit = (Sequelize) => ({
  created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
  updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
  created_by: { type: Sequelize.UUID, allowNull: true },
  updated_by: { type: Sequelize.UUID, allowNull: true },
});

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        schemeTable,
        {
          business_id: businessId(Sequelize),
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          sales_scheme_code: { type: Sequelize.INTEGER, allowNull: false },
          scheme_name: { type: Sequelize.TEXT, allowNull: false },
          scheme_label: { type: Sequelize.STRING(60), allowNull: true, comment: 'Short text printed under the line, e.g. "Buy 2 Save ₹6"' },
          scheme_type: { type: Sequelize.STRING(20), allowNull: false, comment: 'multi_buy | buy_x_get_y | item_discount | bill_discount' },
          benefit_type: { type: Sequelize.STRING(20), allowNull: false, comment: 'fixed_price | amount_off | percent_off | free' },
          benefit_value: { type: Sequelize.DECIMAL(18, 4), allowNull: false, defaultValue: 0 },
          buy_qty: { type: Sequelize.DECIMAL(18, 3), allowNull: true },
          get_qty: { type: Sequelize.DECIMAL(18, 3), allowNull: true },
          max_discount: { type: Sequelize.DECIMAL(18, 2), allowNull: true, comment: 'Cap per bill line / per bill' },
          min_bill_amount: { type: Sequelize.DECIMAL(18, 2), allowNull: true },
          valid_from: { type: Sequelize.DATEONLY, allowNull: false },
          valid_to: { type: Sequelize.DATEONLY, allowNull: true },
          days_of_week: { type: Sequelize.ARRAY(Sequelize.SMALLINT), allowNull: true, comment: 'ISO 1 = Monday … 7 = Sunday; null = every day' },
          time_from: { type: Sequelize.TIME, allowNull: true },
          time_to: { type: Sequelize.TIME, allowNull: true },
          location_master_id: { type: Sequelize.UUID, allowNull: true, comment: 'null = every location' },
          customer_tier: { type: Sequelize.STRING(30), allowNull: true, comment: 'Only for customers of this tier' },
          priority: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          about: { type: Sequelize.TEXT, allowNull: true },
          ...audit(Sequelize),
          version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        },
        { transaction },
      );
      await queryInterface.addConstraint(schemeTable, {
        type: 'foreign key',
        name: 'sales_scheme_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addIndex(schemeTable, { name: 'sales_scheme_code_uq', unique: true, fields: ['business_id', 'sales_scheme_code'], transaction });
      await queryInterface.addIndex(schemeTable, { name: 'sales_scheme_active_idx', fields: ['business_id', 'is_active', 'valid_from'], transaction });
      await queryInterface.addConstraint(schemeTable, {
        type: 'check',
        name: 'sales_scheme_type_check',
        fields: ['scheme_type'],
        where: { scheme_type: ['multi_buy', 'buy_x_get_y', 'item_discount', 'bill_discount'] },
        transaction,
      });
      await queryInterface.addConstraint(schemeTable, {
        type: 'check',
        name: 'sales_scheme_benefit_type_check',
        fields: ['benefit_type'],
        where: { benefit_type: ['fixed_price', 'amount_off', 'percent_off', 'free'] },
        transaction,
      });

      await queryInterface.createTable(
        targetTable,
        {
          business_id: businessId(Sequelize),
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          sales_scheme_id: { type: Sequelize.UUID, allowNull: false },
          target_type: { type: Sequelize.STRING(20), allowNull: false, comment: 'item | category | group | sub_group | brand' },
          target_id: { type: Sequelize.UUID, allowNull: false },
          applies_to: { type: Sequelize.STRING(5), allowNull: false, defaultValue: 'buy', comment: "buy | get (free items of buy_x_get_y)" },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
        },
        { transaction },
      );
      await queryInterface.addConstraint(targetTable, {
        type: 'foreign key',
        name: 'sales_scheme_target_sales_scheme_id_fkey',
        fields: ['business_id', 'sales_scheme_id'],
        references: { table: schemeTable, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addIndex(targetTable, {
        name: 'sales_scheme_target_uq',
        unique: true,
        fields: ['business_id', 'sales_scheme_id', 'applies_to', 'target_type', 'target_id'],
        transaction,
      });

      await queryInterface.createTable(
        couponTable,
        {
          business_id: businessId(Sequelize),
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          sales_coupon_code: { type: Sequelize.INTEGER, allowNull: false },
          coupon_code: { type: Sequelize.STRING(30), allowNull: false, comment: 'Upper case, typed at the counter' },
          coupon_name: { type: Sequelize.TEXT, allowNull: true },
          discount_type: { type: Sequelize.STRING(10), allowNull: false, comment: 'percent | amount' },
          discount_value: { type: Sequelize.DECIMAL(18, 4), allowNull: false },
          max_discount: { type: Sequelize.DECIMAL(18, 2), allowNull: true },
          min_bill_amount: { type: Sequelize.DECIMAL(18, 2), allowNull: true },
          valid_from: { type: Sequelize.DATEONLY, allowNull: false },
          valid_to: { type: Sequelize.DATEONLY, allowNull: true },
          usage_limit: { type: Sequelize.INTEGER, allowNull: true, comment: 'Total posted bills; null = unlimited' },
          per_customer_limit: { type: Sequelize.INTEGER, allowNull: true },
          requires_customer: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
          location_master_id: { type: Sequelize.UUID, allowNull: true },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...audit(Sequelize),
          version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        },
        { transaction },
      );
      await queryInterface.addConstraint(couponTable, {
        type: 'foreign key',
        name: 'sales_coupon_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addIndex(couponTable, { name: 'sales_coupon_code_uq', unique: true, fields: ['business_id', 'sales_coupon_code'], transaction });
      await queryInterface.addIndex(couponTable, { name: 'sales_coupon_coupon_code_uq', unique: true, fields: ['business_id', 'coupon_code'], transaction });
      await queryInterface.addConstraint(couponTable, {
        type: 'check',
        name: 'sales_coupon_discount_type_check',
        fields: ['discount_type'],
        where: { discount_type: ['percent', 'amount'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable(couponTable, { transaction });
      await queryInterface.dropTable(targetTable, { transaction });
      await queryInterface.dropTable(schemeTable, { transaction });
    });
  },
};
