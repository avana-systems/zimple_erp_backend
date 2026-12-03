'use strict';

/**
 * mastercreations.role_master — a named staff role with POS limits. PK (business_id, id);
 * role_master_code is a running number per business.
 */
const table = { schema: 'mastercreations', tableName: 'role_master' };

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
          role_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          role_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          is_system: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          max_line_discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: true,
          },
          max_bill_discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: true,
          },
          max_refund_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          max_cash_payout: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          can_override_price: {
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
        name: 'role_master_business_id_role_master_code_key',
        fields: ['business_id', 'role_master_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'role_master_business_id_role_name_key',
        fields: ['business_id', 'role_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
