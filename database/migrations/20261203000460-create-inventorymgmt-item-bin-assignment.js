'use strict';

/**
 * inventorymgmt.item_bin_assignment — which bins an item is stored in at a location.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_bin_assignment' };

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
            references: { model: { schema: 'mastercreations', tableName: 'business_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          bin_location_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          is_default: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          updated_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_bin_assignment_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_bin_assignment_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_bin_assignment_bin_location_id_fkey',
        fields: ['business_id', 'bin_location_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'bin_location' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_bin_assignment_item_bin_key',
        fields: ['business_id', 'item_master_id', 'bin_location_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
