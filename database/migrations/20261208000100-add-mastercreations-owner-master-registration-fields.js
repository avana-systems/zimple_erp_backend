'use strict';

/**
 * mastercreations.owner_master — fields from the Owner Registration screen:
 * username (third login identifier), terms acceptance, and the Business Details "Save as Draft" payload.
 */
const table = { schema: 'mastercreations', tableName: 'owner_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        table,
        'username',
        { type: Sequelize.CITEXT, allowNull: true, comment: 'Login; unique when set (3–30: a-z 0-9 . _ , starts with a letter)' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'terms_accepted_at',
        { type: Sequelize.DATE, allowNull: true, comment: 'Terms of Service, Privacy Policy and SMS/WhatsApp alert consent' },
        { transaction },
      );
      await queryInterface.addColumn(
        table,
        'business_registration_draft',
        { type: Sequelize.JSONB, allowNull: true, comment: 'Business Details form saved as draft; cleared on registration' },
        { transaction },
      );

      await queryInterface.addIndex(table, {
        name: 'owner_master_username_uq',
        unique: true,
        fields: ['username'],
        where: { username: { [Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(table, 'owner_master_username_uq', { transaction });
      await queryInterface.removeColumn(table, 'business_registration_draft', { transaction });
      await queryInterface.removeColumn(table, 'terms_accepted_at', { transaction });
      await queryInterface.removeColumn(table, 'username', { transaction });
    });
  },
};
