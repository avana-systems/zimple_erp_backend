'use strict';

/**
 * inventorymgmt.item_master_image — pack shots of an item (POS visual lookup, digital receipts, catalog sync).
 * The file lives in media storage under storage_key; one image per item is primary.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_master_image' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          business_id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          item_master_id: { type: Sequelize.UUID, allowNull: false },
          image_view: { type: Sequelize.TEXT, allowNull: false, defaultValue: 'front', comment: 'front | back | side | top | nutrition | lifestyle | other' },
          is_primary: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
          sort_order: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
          storage_key: { type: Sequelize.TEXT, allowNull: false },
          file_name: { type: Sequelize.TEXT, allowNull: false, comment: 'Name of the uploaded file' },
          mime_type: { type: Sequelize.STRING(40), allowNull: false },
          file_size: { type: Sequelize.INTEGER, allowNull: false, comment: 'bytes' },
          width_px: { type: Sequelize.INTEGER, allowNull: true },
          height_px: { type: Sequelize.INTEGER, allowNull: true },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          created_by: { type: Sequelize.UUID, allowNull: true },
          updated_by: { type: Sequelize.UUID, allowNull: true },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_image_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'item_master_image_image_view_check',
        fields: ['image_view'],
        where: { image_view: ['front', 'back', 'side', 'top', 'nutrition', 'lifestyle', 'other'] },
        transaction,
      });
      await queryInterface.addIndex(table, { name: 'item_master_image_item_idx', fields: ['business_id', 'item_master_id', 'sort_order'], transaction });
      await queryInterface.addIndex(table, {
        name: 'item_master_image_primary_uq',
        unique: true,
        fields: ['business_id', 'item_master_id'],
        where: { is_primary: true },
        transaction,
      });
      await queryInterface.addIndex(table, { name: 'item_master_image_storage_key_uq', unique: true, fields: ['storage_key'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
