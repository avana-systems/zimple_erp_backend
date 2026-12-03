'use strict';

/**
 * salesmgmt.sales_setting — one row per business: POS pricing, discount limits, rounding, numbering.
 */
const table = { schema: 'salesmgmt', tableName: 'sales_setting' };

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
          price_includes_tax: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            comment: 'Sale rates are GST inclusive (retail MRP style)',
          },
          max_line_discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '10',
          },
          max_bill_discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '10',
          },
          round_off_to: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '1',
            comment: 'Round bill to this amount; 0 = no rounding',
          },
          allow_credit_sales: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          require_open_shift: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          bill_number_prefix: {
            type: Sequelize.STRING(10),
            allowNull: false,
            defaultValue: 'INV',
          },
          return_number_prefix: {
            type: Sequelize.STRING(10),
            allowNull: false,
            defaultValue: 'SR',
          },
          credit_note_prefix: {
            type: Sequelize.STRING(10),
            allowNull: false,
            defaultValue: 'CN',
          },
          credit_note_validity_days: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 365,
          },
          allow_sale_above_mrp: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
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
        name: 'sales_setting_business_id_key',
        fields: ['business_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
