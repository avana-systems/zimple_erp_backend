'use strict';

/**
 * mastercreations.owner_master — a business owner and their login (client OwnerMaster).
 * Staff log in through employee_master (Phase 2).
 */
const table = { schema: 'mastercreations', tableName: 'owner_master' };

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
          first_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          last_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          email: {
            type: Sequelize.CITEXT,
            allowNull: true,
            comment: 'Login; unique when set',
          },
          mobile: {
            type: Sequelize.STRING(15),
            allowNull: true,
            comment: 'Login, E.164 (+919845012345); unique when set',
          },
          whatsapp: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          password_hash: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'bcrypt, cost 12',
          },
          mfa_secret_enc: {
            type: Sequelize.BLOB,
            allowNull: true,
            comment: 'TOTP secret, AES-256-GCM',
          },
          mfa_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'pending_verification',
          },
          address1: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          address2: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          city: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          pin: {
            type: Sequelize.STRING(6),
            allowNull: true,
          },
          district: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          state: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          country: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'India',
          },
          email_verified_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          mobile_verified_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          failed_login_count: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          locked_until: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          password_changed_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          last_login_at: {
            type: Sequelize.DATE,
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

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'owner_master_status_check',
        fields: ['status'],
        where: { status: ['pending_verification', 'active', 'suspended', 'disabled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'owner_master_login_present',
        fields: ['email', 'mobile'],
        where: { [Op.or]: [{ email: { [Op.ne]: null } }, { mobile: { [Op.ne]: null } }] },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'owner_master_email_uq',
        unique: true,
        fields: ['email'],
        where: { email: { [Op.ne]: null } },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'owner_master_mobile_uq',
        unique: true,
        fields: ['mobile'],
        where: { mobile: { [Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
