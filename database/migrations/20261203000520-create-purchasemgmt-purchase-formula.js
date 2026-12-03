'use strict';

/**
 * purchasemgmt.purchase_formula — pricing rules that derive sale rate / MRP from the purchase cost (SRD 4.11).
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_formula' };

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
          purchase_formula_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          formula_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          basis: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'landed_cost',
          },
          sale_rate_operation: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'markup_pct',
          },
          sale_rate_value: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          mrp_operation: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          mrp_value: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: true,
          },
          rounding: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'none',
          },
          cap_at_mrp: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          applies_to_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'all',
          },
          applies_to_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          priority: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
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
        name: 'purchase_formula_business_id_code_key',
        fields: ['business_id', 'purchase_formula_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'purchase_formula_name_key',
        fields: ['business_id', 'formula_name'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_formula_basis_check',
        fields: ['basis'],
        where: { basis: ['purchase_rate', 'landed_cost', 'mrp'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_formula_sale_op_check',
        fields: ['sale_rate_operation'],
        where: { sale_rate_operation: ['markup_pct', 'markdown_pct', 'margin_pct'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_formula_rounding_check',
        fields: ['rounding'],
        where: { rounding: ['none', 'nearest_1', 'nearest_5', 'nearest_10', 'end_9'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_formula_applies_check',
        fields: ['applies_to_type'],
        where: { applies_to_type: ['all', 'company', 'brand', 'category', 'group', 'item'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
