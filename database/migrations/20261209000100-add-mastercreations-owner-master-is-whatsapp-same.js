'use strict';

/**
 * mastercreations.owner_master — "WhatsApp number is same as mobile" checkbox from Owner Registration.
 * When true, whatsapp always equals mobile. Existing owners with a different WhatsApp number get false.
 */
const table = { schema: 'mastercreations', tableName: 'owner_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        table,
        'is_whatsapp_same',
        {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
          comment: 'WhatsApp number is same as mobile; whatsapp then mirrors mobile',
        },
        { transaction },
      );

      await queryInterface.bulkUpdate(
        table,
        { is_whatsapp_same: false },
        {
          whatsapp: { [Op.ne]: null },
          [Op.or]: [{ mobile: null }, Sequelize.where(Sequelize.col('whatsapp'), Op.ne, Sequelize.col('mobile'))],
        },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'is_whatsapp_same');
  },
};
