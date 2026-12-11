'use strict';

/**
 * customermgmt.customer_notification_log — every WhatsApp message sent to a customer (scheduled or manual).
 * The unique (business_id, customer_master_id, notification_type, period_key) makes scheduled sends once-only:
 * a re-run of a job skips customers already messaged for that period, and retries only failed rows.
 */
const table = { schema: 'customermgmt', tableName: 'customer_notification_log' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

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
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          notification_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'birthday_greeting | anniversary_greeting | monthly_statement | statement',
          },
          period_key: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'Once-only key: the date for greetings, YYYY-MM for monthly statements, manual:<timestamp> for manual sends',
          },
          channel: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'whatsapp',
          },
          destination: {
            type: Sequelize.STRING(16),
            allowNull: false,
          },
          message: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'pending',
            comment: 'pending | sent | dry_run | failed',
          },
          provider: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          provider_message_id: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          error: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          attempts: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          sent_at: {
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
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'null for scheduled sends',
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'customer_notification_log_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'customer_notification_log_once_key',
        fields: ['business_id', 'customer_master_id', 'notification_type', 'period_key'],
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_notification_log_type_check',
        fields: ['notification_type'],
        where: { notification_type: { [Op.in]: ['birthday_greeting', 'anniversary_greeting', 'monthly_statement', 'statement'] } },
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_notification_log_status_check',
        fields: ['status'],
        where: { status: { [Op.in]: ['pending', 'sent', 'dry_run', 'failed'] } },
        transaction,
      });
      await queryInterface.addIndex(table, {
        name: 'customer_notification_log_recent_idx',
        fields: ['business_id', 'created_at'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
