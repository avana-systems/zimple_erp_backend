'use strict';

/**
 * mastercreations.employee_session — one signed-in device of an employee; refresh tokens rotate, only a hash is stored.
 */
const table = { schema: 'mastercreations', tableName: 'employee_session' };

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
          business_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          employee_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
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


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_session_employee_fkey',
        fields: ['business_id', 'employee_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'employee_session_employee_active_idx',
        fields: ['employee_master_id'],
        where: { revoked_at: { [Op.is]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
