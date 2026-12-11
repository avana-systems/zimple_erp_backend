'use strict';

/**
 * inventorymgmt.item_master — fields of the "Create & Edit Item" screen:
 *   item_size_unit_id      unit of item_size ("1 Litre": size 1, unit LTR), separate from the stock UOM (PCH)
 *   item_case_unit_id      outer pack of item_case_size ("15 Pouches / Box": case size 15, unit BOX)
 *   item_gst_treatment     taxable | exempt | nil_rated | non_gst ("Tax Exempt" toggle; GSTR-1 table 8)
 *   item_ingredients_text  "Ingredients & Preservatives" as printed on the pack (FSSAI)
 *   item_nutrition         nutrition facts, e.g. { "energy_kcal": "900", "fat_g": "100" }
 *   item_structure         adds 'bundle' (the screen's "Hybrid Item": components leave stock when it is sold)
 */
const table = { schema: 'inventorymgmt', tableName: 'item_master' };
const unitRef = { table: { schema: 'inventorymgmt', tableName: 'item_unit' }, fields: ['business_id', 'id'] };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(table, 'item_size_unit_id', { type: Sequelize.UUID, allowNull: true, comment: 'Unit of item_size' }, { transaction });
      await queryInterface.addColumn(table, 'item_case_unit_id', { type: Sequelize.UUID, allowNull: true, comment: 'Outer pack (case / box) unit' }, { transaction });
      await queryInterface.addColumn(table, 'item_gst_treatment', { type: Sequelize.TEXT, allowNull: false, defaultValue: 'taxable' }, { transaction });
      await queryInterface.addColumn(table, 'item_ingredients_text', { type: Sequelize.TEXT, allowNull: true }, { transaction });
      await queryInterface.addColumn(table, 'item_nutrition', { type: Sequelize.JSONB, allowNull: true }, { transaction });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_size_unit_id_fkey',
        fields: ['business_id', 'item_size_unit_id'],
        references: unitRef,
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_case_unit_id_fkey',
        fields: ['business_id', 'item_case_unit_id'],
        references: unitRef,
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'item_master_item_gst_treatment_check',
        fields: ['item_gst_treatment'],
        where: { item_gst_treatment: ['taxable', 'exempt', 'nil_rated', 'non_gst'] },
        transaction,
      });

      await queryInterface.removeConstraint(table, 'item_master_item_structure_check', { transaction });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'item_master_item_structure_check',
        fields: ['item_structure'],
        where: { item_structure: ['simple', 'hybrid_mother', 'hybrid_child', 'club_master', 'bundle'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(table, 'item_master_item_structure_check', { transaction });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'item_master_item_structure_check',
        fields: ['item_structure'],
        where: { item_structure: ['simple', 'hybrid_mother', 'hybrid_child', 'club_master'] },
        transaction,
      });
      await queryInterface.removeConstraint(table, 'item_master_item_gst_treatment_check', { transaction });
      await queryInterface.removeConstraint(table, 'item_master_item_case_unit_id_fkey', { transaction });
      await queryInterface.removeConstraint(table, 'item_master_item_size_unit_id_fkey', { transaction });
      for (const col of ['item_nutrition', 'item_ingredients_text', 'item_gst_treatment', 'item_case_unit_id', 'item_size_unit_id']) {
        await queryInterface.removeColumn(table, col, { transaction });
      }
    });
  },
};
