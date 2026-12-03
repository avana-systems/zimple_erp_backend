'use strict';

/**
 * mastercreations.location_type — what a location may do: sell, buy, hold stock, produce; staff limit (client LocationType).
 * Seeded per business from main.central_data_location_type at registration.
 */
const table = { schema: 'mastercreations', tableName: 'location_type' };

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
          location_type_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          location_type_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          purpose: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          is_sale_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_purchase_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_stock_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          is_production_permitted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          employee_limit: {
            type: Sequelize.INTEGER,
            allowNull: true,
            comment: 'NULL = no limit',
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
        name: 'location_type_business_id_location_type_code_key',
        fields: ['business_id', 'location_type_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'location_type_business_id_location_type_name_key',
        fields: ['business_id', 'location_type_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
