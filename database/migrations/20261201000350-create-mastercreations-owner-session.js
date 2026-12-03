'use strict';

/**
 * mastercreations.owner_session — one signed-in device of an owner; refresh tokens rotate, only a hash is stored.
 * business_id = the business the session is working in.
 */
const table = { schema: 'mastercreations', tableName: 'owner_session' };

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
            comment: 'Also the session id (sid) inside access tokens',
          },
          owner_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: { schema: 'mastercreations', tableName: 'owner_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'CASCADE',
          },
          business_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Business bound to this session (checked by the app, no FK)',
          },
          refresh_token_hash: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'HMAC; rotated on every refresh',
          },
          device_label: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          user_agent: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          ip_address: {
            type: Sequelize.STRING(45),
            allowNull: true,
          },
          last_used_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          expires_at: {
            type: Sequelize.DATE,
            allowNull: false,
          },
          revoked_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          revoke_reason: {
            type: Sequelize.TEXT,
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
        },
        { transaction },
      );

      await queryInterface.addIndex(table, {
        name: 'owner_session_owner_active_idx',
        fields: ['owner_id'],
        where: { revoked_at: { [Op.is]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
