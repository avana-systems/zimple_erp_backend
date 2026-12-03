'use strict';

/** mastercreations.role_permission — which permissions a role has. PK (business_id, role_master_id, permission_code). */
const table = { schema: 'mastercreations', tableName: 'role_permission' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          business_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          role_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          permission_code: {
            type: Sequelize.TEXT,
            allowNull: false,
            primaryKey: true,
            references: { model: { schema: 'main', tableName: 'central_data_permission' }, key: 'permission_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
        },
        { transaction },
      );

      // Composite FK keeps a grant inside its own business.
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'role_permission_business_id_role_master_id_fkey',
        fields: ['business_id', 'role_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'role_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
