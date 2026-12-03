'use strict';

/**
 * inventorymgmt.item_unit — units of measure with GST UQC codes (client ItemUnit).
 */
const table = { schema: 'inventorymgmt', tableName: 'item_unit' };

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
          item_unit_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          item_unit_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          item_unit_uqc_code: {
            type: Sequelize.STRING(3),
            allowNull: true,
          },
          item_unit_quantity_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'count',
          },
          item_unit_decimals: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            defaultValue: 0,
            comment: 'Allowed decimals in quantities',
          },
          about: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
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
            comment: 'owner or employee id',
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          version: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
            comment: 'Optimistic locking',
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_unit_business_id_item_unit_code_key',
        fields: ['business_id', 'item_unit_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_unit_business_id_item_unit_name_key',
        fields: ['business_id', 'item_unit_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
