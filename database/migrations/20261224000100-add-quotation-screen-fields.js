'use strict';

/**
 * Quotation entry screen:
 * - salesmgmt.sales_quotation_register.reference_no — "REFERENCE / ENQUIRY" (customer enquiry / RFQ number).
 * - salesmgmt.sales_setting.quotation_validity_days — default "Valid Until" = quotation date + this many days ("14 Days Validity").
 * - salesmgmt.sales_setting.quotation_terms — default "TERMS & NOTES" for a new quotation.
 * - customermgmt.customer_notification_log: notification_type 'quotation' ("Send WhatsApp").
 */
const quotation = { schema: 'salesmgmt', tableName: 'sales_quotation_register' };
const setting = { schema: 'salesmgmt', tableName: 'sales_setting' };
const log = { schema: 'customermgmt', tableName: 'customer_notification_log' };
const OLD_TYPES = ['birthday_greeting', 'anniversary_greeting', 'monthly_statement', 'statement'];

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(quotation, 'reference_no', {
        type: Sequelize.STRING(50),
        allowNull: true,
        comment: 'Customer enquiry / RFQ reference',
      }, { transaction });
      await queryInterface.addColumn(setting, 'quotation_validity_days', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 14,
        comment: 'Default quote validity: valid_until = quotation_date + this many days',
      }, { transaction });
      await queryInterface.addColumn(setting, 'quotation_terms', {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: 'Default terms & notes printed on a new quotation',
      }, { transaction });

      await queryInterface.removeConstraint(log, 'customer_notification_log_type_check', { transaction });
      await queryInterface.addConstraint(log, {
        type: 'check',
        name: 'customer_notification_log_type_check',
        fields: ['notification_type'],
        where: { notification_type: { [Op.in]: [...OLD_TYPES, 'quotation'] } },
        transaction,
      });
    });
  },

  async down(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkDelete(log, { notification_type: 'quotation' }, { transaction });
      await queryInterface.removeConstraint(log, 'customer_notification_log_type_check', { transaction });
      await queryInterface.addConstraint(log, {
        type: 'check',
        name: 'customer_notification_log_type_check',
        fields: ['notification_type'],
        where: { notification_type: { [Op.in]: OLD_TYPES } },
        transaction,
      });
      await queryInterface.removeColumn(setting, 'quotation_terms', { transaction });
      await queryInterface.removeColumn(setting, 'quotation_validity_days', { transaction });
      await queryInterface.removeColumn(quotation, 'reference_no', { transaction });
    });
  },
};
