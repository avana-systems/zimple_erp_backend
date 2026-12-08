'use strict';

/** mastercreations.legal_entity_master — constitution of business (as on the GST registration). */
const table = { schema: 'mastercreations', tableName: 'legal_entity_master' };

const CONSTITUTIONS = [
  'sole_proprietorship', 'partnership', 'llp', 'private_limited', 'public_limited', 'opc', 'huf', 'trust_society', 'other',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(table, 'constitution_of_business', { type: Sequelize.TEXT, allowNull: true }, { transaction });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'legal_entity_master_constitution_check',
        fields: ['constitution_of_business'],
        where: { constitution_of_business: CONSTITUTIONS },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(table, 'constitution_of_business');
  },
};
