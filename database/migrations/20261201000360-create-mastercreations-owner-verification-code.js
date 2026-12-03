'use strict';

/** mastercreations.owner_verification_code — one-time codes (email/mobile verification, password reset); HMAC-hashed. */
const table = { schema: 'mastercreations', tableName: 'owner_verification_code' };

module.exports = {
  async up(queryInterface, Sequelize) {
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
            allowNull: true,
            references: { model: { schema: 'mastercreations', tableName: 'owner_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'CASCADE',
          },
          purpose: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          channel: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          target: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'Email address or E.164 mobile',
          },
          code_hash: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'HMAC of purpose + target + code',
          },
          attempts: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          max_attempts: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 5,
          },
          expires_at: {
            type: Sequelize.DATE,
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
            comment: 'Drives the resend cooldown',
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'owner_verification_code_purpose_check',
        fields: ['purpose'],
        where: { purpose: ['email_verification', 'mobile_verification', 'password_reset'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'owner_verification_code_channel_check',
        fields: ['channel'],
        where: { channel: ['email', 'sms'] },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'owner_verification_code_lookup_idx',
        fields: ['target', 'purpose', { name: 'created_at', order: 'DESC' }],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
