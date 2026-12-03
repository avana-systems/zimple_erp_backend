'use strict';

/** mastercreations.owner_mfa_recovery_code — single-use 2FA backup codes of an owner (HMAC-hashed). */
const table = { schema: 'mastercreations', tableName: 'owner_mfa_recovery_code' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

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
          owner_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: { schema: 'mastercreations', tableName: 'owner_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'CASCADE',
          },
          code_hash: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          consumed_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
        },
        { transaction },
      );

      await queryInterface.addIndex(table, {
        name: 'owner_mfa_recovery_code_owner_idx',
        fields: ['owner_id'],
        where: { consumed_at: { [Op.is]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
