'use strict';

/**
 * inventorymgmt.stock_manipulation_type — why stock was adjusted and in which direction (client StockManipulationType).
 */
const table = { schema: 'inventorymgmt', tableName: 'stock_manipulation_type' };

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
          stock_manipulation_type_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          stock_manipulation_type: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          stock_manipulation_operator: {
            type: Sequelize.STRING(1),
            allowNull: false,
            comment: '\'+\' adds, \'-\' removes',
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
        name: 'stock_manipulation_type_business_id_stock_manipulation_type_code_key',
        fields: ['business_id', 'stock_manipulation_type_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'stock_manipulation_type_business_id_stock_manipulation_type_key',
        fields: ['business_id', 'stock_manipulation_type'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'stock_manipulation_type_operator_check',
        fields: ['stock_manipulation_operator'],
        where: { stock_manipulation_operator: ['+', '-'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
