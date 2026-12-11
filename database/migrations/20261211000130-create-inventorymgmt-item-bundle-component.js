'use strict';

/**
 * inventorymgmt.item_bundle_component — what a bundle ("Hybrid Item") is made of. A bundle holds no stock of its own:
 * selling one takes component_qty of every component out of stock (FEFO lots), and a return puts them back.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_bundle_component' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          business_id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          bundle_item_master_id: { type: Sequelize.UUID, allowNull: false },
          component_item_master_id: { type: Sequelize.UUID, allowNull: false },
          component_qty: { type: Sequelize.DECIMAL(18, 3), allowNull: false, comment: 'Component units in one bundle unit' },
          sort_order: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 0 },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          created_by: { type: Sequelize.UUID, allowNull: true },
          updated_by: { type: Sequelize.UUID, allowNull: true },
        },
        { transaction },
      );

      const itemRef = { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] };

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_bundle_component_bundle_item_master_id_fkey',
        fields: ['business_id', 'bundle_item_master_id'],
        references: itemRef,
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_bundle_component_component_item_master_id_fkey',
        fields: ['business_id', 'component_item_master_id'],
        references: itemRef,
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_bundle_component_bundle_component_key',
        fields: ['business_id', 'bundle_item_master_id', 'component_item_master_id'],
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'item_bundle_component_component_qty_check',
        fields: ['component_qty'],
        where: { component_qty: { [Sequelize.Op.gt]: 0 } },
        transaction,
      });
      await queryInterface.addIndex(table, { name: 'item_bundle_component_component_idx', fields: ['business_id', 'component_item_master_id'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
