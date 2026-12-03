'use strict';

/**
 * inventorymgmt.item_master — product structures and serial tracking (SRD 5.03-5.07, 5.31):
 *   item_structure          simple | hybrid_mother | hybrid_child | club_master
 *   parent_item_master_id   the mother of a hybrid child (variant)
 *   variant_attributes      e.g. { "size": "M", "colour": "Red" }
 *   item_is_serial_tracked  every unit carries a serial number
 */
const table = { schema: 'inventorymgmt', tableName: 'item_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(table, 'item_structure', { type: Sequelize.TEXT, allowNull: false, defaultValue: 'simple' }, { transaction });
      await queryInterface.addColumn(table, 'parent_item_master_id', { type: Sequelize.UUID, allowNull: true }, { transaction });
      await queryInterface.addColumn(table, 'variant_attributes', { type: Sequelize.JSONB, allowNull: true }, { transaction });
      await queryInterface.addColumn(table, 'item_is_serial_tracked', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false }, { transaction });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'item_master_item_structure_check',
        fields: ['item_structure'],
        where: { item_structure: ['simple', 'hybrid_mother', 'hybrid_child', 'club_master'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_parent_item_master_id_fkey',
        fields: ['business_id', 'parent_item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addIndex(table, { name: 'item_master_parent_idx', fields: ['business_id', 'parent_item_master_id'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(table, 'item_master_parent_idx', { transaction });
      await queryInterface.removeConstraint(table, 'item_master_parent_item_master_id_fkey', { transaction });
      await queryInterface.removeConstraint(table, 'item_master_item_structure_check', { transaction });
      for (const col of ['item_is_serial_tracked', 'variant_attributes', 'parent_item_master_id', 'item_structure']) {
        await queryInterface.removeColumn(table, col, { transaction });
      }
    });
  },
};
