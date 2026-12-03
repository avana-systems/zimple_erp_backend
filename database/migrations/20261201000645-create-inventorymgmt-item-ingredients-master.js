'use strict';

/**
 * inventorymgmt.item_ingredients_master — ingredient list with veg marker and hazard level (client ItemIngredientsMaster).
 */
const table = { schema: 'inventorymgmt', tableName: 'item_ingredients_master' };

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
          item_ingredients_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          ingredient_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          ingredient_description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          ingredient_is_red_dot: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'Non-vegetarian marker',
          },
          ingredient_is_allergen: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          ingredient_health_hazard_level: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'none',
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
        type: 'check',
        name: 'item_ingredients_master_hazard_check',
        fields: ['ingredient_health_hazard_level'],
        where: { ingredient_health_hazard_level: ['none', 'low', 'medium', 'high'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_ingredients_master_business_id_code_key',
        fields: ['business_id', 'item_ingredients_master_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_ingredients_master_business_id_name_key',
        fields: ['business_id', 'ingredient_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
