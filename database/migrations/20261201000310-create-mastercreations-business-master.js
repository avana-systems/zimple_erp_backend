'use strict';

/**
 * mastercreations.business_master — one business (the tenant) owned by an owner (client BusinessMaster).
 * Every business-owned table carries business_id. Policy columns default until the Phase 2 setup wizard.
 */
const table = { schema: 'mastercreations', tableName: 'business_master' };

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
          business_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            autoIncrement: true,
            unique: true,
            comment: 'Running business number (client <table>_code convention); set by the database',
          },
          owner_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: { schema: 'mastercreations', tableName: 'owner_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          business_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          email: {
            type: Sequelize.CITEXT,
            allowNull: true,
          },
          mobile: {
            type: Sequelize.STRING(15),
            allowNull: true,
            comment: 'E.164',
          },
          whatsapp: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          address1: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          address2: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          city: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          pin: {
            type: Sequelize.STRING(6),
            allowNull: true,
          },
          district: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          state_code: {
            type: Sequelize.CHAR(2),
            allowNull: true,
            references: { model: { schema: 'main', tableName: 'central_data_state' }, key: 'state_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          country: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'India',
          },
          setup_completed_at: {
            type: Sequelize.DATE,
            allowNull: true,
            comment: 'Set when the Initial Company Setup Wizard is completed (status onboarding -> active)',
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'onboarding',
          },
          currency_code: {
            type: Sequelize.CHAR(3),
            allowNull: false,
            defaultValue: 'INR',
            references: { model: { schema: 'main', tableName: 'central_data_currency' }, key: 'currency_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          time_zone: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'Asia/Kolkata',
          },
          stock_posting_point: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'invoice',
          },
          costing_method: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'weighted_average',
          },
          batch_pick_rule: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'fefo',
          },
          negative_stock_policy: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'block',
          },
          offline_stock_policy: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'allow_and_flag',
          },
          cpp_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'Common Product Pool',
          },
          quick_customer_add: {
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
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'business_master_status_check',
        fields: ['status'],
        where: { status: ['onboarding', 'active', 'suspended', 'closed'] },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'business_master_owner_idx',
        fields: ['owner_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
