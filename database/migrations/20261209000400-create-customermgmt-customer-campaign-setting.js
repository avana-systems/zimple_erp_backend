'use strict';

/**
 * customermgmt.customer_campaign_setting — one row per business: which automatic WhatsApp messages the scheduler
 * sends (birthday wishes, anniversary wishes ahead of the date, the monthly statement) and their wording.
 * Placeholders in messages: {customer_name}, {business_name}, {points}, {date}.
 */
const table = { schema: 'customermgmt', tableName: 'customer_campaign_setting' };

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
          birthday_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'Send a WhatsApp greeting on the customer birthday',
          },
          birthday_message: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'Happy birthday, {customer_name}! Warm wishes from all of us at {business_name}. Shop with us today to earn double loyalty points.',
          },
          anniversary_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'Send a WhatsApp greeting before the customer anniversary',
          },
          anniversary_days_before: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 3,
            comment: 'Days ahead of the anniversary to send (0 = on the day)',
          },
          anniversary_message: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'Dear {customer_name}, your anniversary is coming up on {date}. {business_name} wishes you both a wonderful celebration!',
          },
          monthly_statement_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
            comment: 'On the 1st, send last month statement to customers with customer_ebill_auto on',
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
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'customer_campaign_setting_business_id_key',
        fields: ['business_id'],
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_campaign_setting_days_before_check',
        fields: ['anniversary_days_before'],
        where: { anniversary_days_before: { [Op.between]: [0, 30] } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
