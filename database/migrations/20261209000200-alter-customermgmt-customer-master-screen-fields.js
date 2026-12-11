'use strict';

/**
 * customermgmt.customer_master — Create & Edit Customer screen:
 * - customer_type becomes b2b_wholesale | b2c_retail | institutional (retail → b2c_retail; wholesale, b2b → b2b_wholesale)
 * - contact person, "WhatsApp same as phone", postal area / district, e-bill auto-send, customer tier
 * customer_gstin also holds a UIN for institutional customers (both are 15 characters).
 */
const table = { schema: 'customermgmt', tableName: 'customer_master' };

const TYPES = ['b2b_wholesale', 'b2c_retail', 'institutional'];
const OLD_TYPES = ['retail', 'wholesale', 'b2b'];
const TIERS = ['standard', 'silver', 'gold', 'platinum', 'vip', 'enterprise'];

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(table, 'customer_master_customer_type_check', { transaction });
      await queryInterface.bulkUpdate(table, { customer_type: 'b2c_retail' }, { customer_type: 'retail' }, { transaction });
      await queryInterface.bulkUpdate(table, { customer_type: 'b2b_wholesale' }, { customer_type: ['wholesale', 'b2b'] }, { transaction });
      await queryInterface.changeColumn(
        table,
        'customer_type',
        { type: Sequelize.TEXT, allowNull: false, defaultValue: 'b2c_retail', comment: TYPES.join(', ') },
        { transaction },
      );
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_master_customer_type_check',
        fields: ['customer_type'],
        where: { customer_type: TYPES },
        transaction,
      });

      await queryInterface.addColumn(
        table,
        'customer_contact_person',
        { type: Sequelize.TEXT, allowNull: true, comment: 'Authorised signatory or manager' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_is_whatsapp_same',
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true, comment: 'WhatsApp same as phone; customer_whatsapp then mirrors customer_phone' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_district',
        { type: Sequelize.TEXT, allowNull: true, comment: 'Postal area / district of the pincode' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_ebill_auto',
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false, comment: 'Send digital invoices / statements automatically' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'customer_tier',
        { type: Sequelize.TEXT, allowNull: false, defaultValue: 'standard' },
        { transaction },
      );
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_master_customer_tier_check',
        fields: ['customer_tier'],
        where: { customer_tier: TIERS },
        transaction,
      });

      await queryInterface.bulkUpdate(
        table,
        { customer_is_whatsapp_same: false },
        {
          customer_whatsapp: { [Op.ne]: null },
          [Op.or]: [{ customer_phone: null }, Sequelize.where(Sequelize.col('customer_whatsapp'), Op.ne, Sequelize.col('customer_phone'))],
        },
        { transaction },
      );
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const col of ['customer_tier', 'customer_ebill_auto', 'customer_district', 'customer_is_whatsapp_same', 'customer_contact_person']) {
        await queryInterface.removeColumn(table, col, { transaction });
      }

      await queryInterface.removeConstraint(table, 'customer_master_customer_type_check', { transaction });
      await queryInterface.bulkUpdate(table, { customer_type: 'retail' }, { customer_type: ['b2c_retail', 'institutional'] }, { transaction });
      await queryInterface.bulkUpdate(table, { customer_type: 'b2b' }, { customer_type: 'b2b_wholesale' }, { transaction });
      await queryInterface.changeColumn(
        table,
        'customer_type',
        { type: Sequelize.TEXT, allowNull: false, defaultValue: 'retail', comment: OLD_TYPES.join(', ') },
        { transaction },
      );
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_master_customer_type_check',
        fields: ['customer_type'],
        where: { customer_type: OLD_TYPES },
        transaction,
      });
    });
  },
};
