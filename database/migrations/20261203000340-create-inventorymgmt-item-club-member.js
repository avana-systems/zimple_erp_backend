'use strict';

/**
 * inventorymgmt.item_club_member — master–slave product club: member items roll up to a club master (SRD 5.05-5.07).
 */
const table = { schema: 'inventorymgmt', tableName: 'item_club_member' };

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
          club_master_item_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          member_item_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          conversion_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '1',
            comment: 'Master units per one member unit',
          },
          sort_order: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            defaultValue: 0,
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
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_club_member_club_master_item_id_fkey',
        fields: ['business_id', 'club_master_item_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_club_member_member_item_id_fkey',
        fields: ['business_id', 'member_item_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_club_member_member_key',
        fields: ['business_id', 'member_item_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
