'use strict';

/** inventorymgmt.item_child_barcode — consignment lots stay the supplier's property until sold (SRD 5.35). */
const table = { schema: 'inventorymgmt', tableName: 'item_child_barcode' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(table, 'is_consignment', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'is_consignment');
  },
};
