'use strict';

/**
 * inventorymgmt.item_master_category_link — extra (secondary) category trees an item is listed under,
 * besides its primary item_category / item_group / item_sub_group on item_master.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_master_category_link' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          business_id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          item_master_id: { type: Sequelize.UUID, allowNull: false },
          item_category_id: { type: Sequelize.UUID, allowNull: false },
          item_group_id: { type: Sequelize.UUID, allowNull: true },
          item_sub_group_id: { type: Sequelize.UUID, allowNull: true },
          sort_order: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          created_by: { type: Sequelize.UUID, allowNull: true },
          updated_by: { type: Sequelize.UUID, allowNull: true },
        },
        { transaction },
      );

      const fk = (name, field, refTable, onDelete = 'NO ACTION') =>
        queryInterface.addConstraint(table, {
          type: 'foreign key',
          name,
          fields: ['business_id', field],
          references: { table: { schema: 'inventorymgmt', tableName: refTable }, fields: ['business_id', 'id'] },
          onUpdate: 'NO ACTION',
          onDelete,
          transaction,
        });

      await fk('item_master_category_link_item_master_id_fkey', 'item_master_id', 'item_master', 'CASCADE');
      await fk('item_master_category_link_item_category_id_fkey', 'item_category_id', 'item_category');
      await fk('item_master_category_link_item_group_id_fkey', 'item_group_id', 'item_group');
      await fk('item_master_category_link_item_sub_group_id_fkey', 'item_sub_group_id', 'item_sub_group');

      await queryInterface.addIndex(table, { name: 'item_master_category_link_item_idx', fields: ['business_id', 'item_master_id'], transaction });
      await queryInterface.addIndex(table, { name: 'item_master_category_link_category_idx', fields: ['business_id', 'item_category_id'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
