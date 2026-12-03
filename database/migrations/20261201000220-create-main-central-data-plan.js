'use strict';

/** main.central_data_plan — SaaS subscription plans; NULL limit = unlimited (SRD §4.7). */
const table = { schema: 'main', tableName: 'central_data_plan' };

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
          plan_code: {
            type: Sequelize.STRING(30),
            allowNull: false,
            unique: true,
            comment: 'Business key used by the API, e.g. growth',
          },
          plan_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          plan_description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          currency_code: {
            type: Sequelize.CHAR(3),
            allowNull: false,
            defaultValue: 'INR',
            references: { model: { schema: 'main', tableName: 'central_data_currency' }, key: 'currency_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          price_monthly: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          price_yearly: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          trial_days: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            defaultValue: 14,
          },
          max_users: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          max_locations: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          max_legal_entities: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          max_storage_mb: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          features: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: Sequelize.literal("'[]'::jsonb"),
            comment: 'Module codes, e.g. ["pos","multi_location"]',
          },
          is_public: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          sort_order: {
            type: Sequelize.INTEGER,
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
        },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
