'use strict';

/**
 * POS Counter screen: "Fast Pick & Non-Barcode Items (Produce, Loose Grains, Bakery, Bags & Packs)", PLU tiles,
 * weighing-scale labels, and the "UPI / QR" tender.
 *
 * inventorymgmt.item_master
 *   item_plu_code         PLU typed / embedded in scale labels ("PLU-14"), unique per business
 *   item_is_quick_pick    shown as a tile on the fast-pick panel
 *   item_quick_pick_group panel tab ("Produce", "Loose Grains", …)
 *   item_quick_pick_sort  order inside the tab
 * salesmgmt.sales_setting — weighing-scale (price-embedded / weight-embedded) EAN-13 labels:
 *   scale_barcode_enabled, scale_barcode_prefixes ('21,22'), scale_plu_length (5), scale_value_type (weight | price),
 *   scale_value_decimals (3 for kg with grams, 2 for rupees with paise). Layout: prefix(2) + PLU + value + check digit.
 * accounts.mode_of_payment — mop_upi_vpa / mop_upi_payee_name: the counter's UPI ID for dynamic QR (upi://pay intent).
 */
const item = { schema: 'inventorymgmt', tableName: 'item_master' };
const setting = { schema: 'salesmgmt', tableName: 'sales_setting' };
const mop = { schema: 'accounts', tableName: 'mode_of_payment' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (table, name, spec) => queryInterface.addColumn(table, name, spec, { transaction });

      await add(item, 'item_plu_code', { type: Sequelize.STRING(6), allowNull: true, comment: 'Price look-up code (digits)' });
      await add(item, 'item_is_quick_pick', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
      await add(item, 'item_quick_pick_group', { type: Sequelize.STRING(40), allowNull: true });
      await add(item, 'item_quick_pick_sort', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
      await queryInterface.addIndex(item, {
        name: 'item_master_plu_code_uq',
        unique: true,
        fields: ['business_id', 'item_plu_code'],
        where: { item_plu_code: { [Sequelize.Op.ne]: null } },
        transaction,
      });
      await queryInterface.addIndex(item, {
        name: 'item_master_quick_pick_idx',
        fields: ['business_id', 'item_quick_pick_group', 'item_quick_pick_sort'],
        where: { item_is_quick_pick: true },
        transaction,
      });

      await add(setting, 'scale_barcode_enabled', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
      await add(setting, 'scale_barcode_prefixes', { type: Sequelize.STRING(30), allowNull: false, defaultValue: '21,22,23,24,25,26,27,28,29' });
      await add(setting, 'scale_plu_length', { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 5 });
      await add(setting, 'scale_value_type', { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'weight', comment: 'weight | price' });
      await add(setting, 'scale_value_decimals', { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 3 });

      await add(mop, 'mop_upi_vpa', { type: Sequelize.STRING(100), allowNull: true, comment: 'UPI ID that receives QR payments' });
      await add(mop, 'mop_upi_payee_name', { type: Sequelize.STRING(100), allowNull: true });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn(mop, 'mop_upi_payee_name', { transaction });
      await queryInterface.removeColumn(mop, 'mop_upi_vpa', { transaction });
      for (const c of ['scale_value_decimals', 'scale_value_type', 'scale_plu_length', 'scale_barcode_prefixes', 'scale_barcode_enabled']) {
        await queryInterface.removeColumn(setting, c, { transaction });
      }
      await queryInterface.removeIndex(item, 'item_master_quick_pick_idx', { transaction });
      await queryInterface.removeIndex(item, 'item_master_plu_code_uq', { transaction });
      for (const c of ['item_quick_pick_sort', 'item_quick_pick_group', 'item_is_quick_pick', 'item_plu_code']) await queryInterface.removeColumn(item, c, { transaction });
    });
  },
};
