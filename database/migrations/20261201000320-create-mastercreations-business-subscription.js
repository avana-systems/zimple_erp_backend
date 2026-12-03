'use strict';

/** mastercreations.business_subscription — a business's plan; at most one live row per business. */
const table = { schema: 'mastercreations', tableName: 'business_subscription' };
const LIVE = ['trialing', 'active', 'past_due', 'suspended'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          business_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: { schema: 'mastercreations', tableName: 'business_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          plan_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: { schema: 'main', tableName: 'central_data_plan' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          billing_cycle: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'monthly',
          },
          trial_ends_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          current_period_start: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          current_period_end: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          grace_until: {
            type: Sequelize.DATE,
            allowNull: true,
            comment: 'Overdue grace period',
          },
          cancelled_at: {
            type: Sequelize.DATE,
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
        type: 'check',
        name: 'business_subscription_status_check',
        fields: ['status'],
        where: { status: [...LIVE, 'cancelled', 'expired'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'business_subscription_billing_cycle_check',
        fields: ['billing_cycle'],
        where: { billing_cycle: ['monthly', 'yearly'] },
        transaction,
      });

      // At most one live subscription per business; cancelled/expired rows stay as history.
      await queryInterface.addIndex(table, {
        name: 'business_subscription_live_uq',
        unique: true,
        fields: ['business_id'],
        where: { status: LIVE },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
