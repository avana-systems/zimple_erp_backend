'use strict';

/**
 * inventorymgmt.item_master_ingredient — ingredients of an item in label order.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_master_ingredient' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          business_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          item_ingredients_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          sort_order: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            defaultValue: 0,
          },
          content_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: true,
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_ingredient_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_ingredient_item_ingredients_master_id_fkey',
        fields: ['business_id', 'item_ingredients_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_ingredients_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
