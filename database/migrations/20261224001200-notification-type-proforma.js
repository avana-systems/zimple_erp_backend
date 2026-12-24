'use strict';

/**
 * Proforma "Save & Send PI": customermgmt.customer_notification_log accepts notification_type 'proforma'
 * (CUSTOMER_NOTIFICATION_TYPES already lists it; the check constraint did not, so every send failed).
 */
const { Op } = require('sequelize');

const log = { schema: 'customermgmt', tableName: 'customer_notification_log' };
const PREVIOUS_TYPES = ['birthday_greeting', 'anniversary_greeting', 'monthly_statement', 'statement', 'quotation'];

const setTypes = (queryInterface, types, transaction) =>
  queryInterface.addConstraint(log, {
    type: 'check',
    name: 'customer_notification_log_type_check',
    fields: ['notification_type'],
    where: { notification_type: { [Op.in]: types } },
    transaction,
  });

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(log, 'customer_notification_log_type_check', { transaction });
      await setTypes(queryInterface, [...PREVIOUS_TYPES, 'proforma'], transaction);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.bulkDelete(log, { notification_type: 'proforma' }, { transaction });
      await queryInterface.removeConstraint(log, 'customer_notification_log_type_check', { transaction });
      await setTypes(queryInterface, PREVIOUS_TYPES, transaction);
    });
  },
};
