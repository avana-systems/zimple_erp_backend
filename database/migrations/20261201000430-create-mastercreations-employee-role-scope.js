'use strict';

/**
 * mastercreations.employee_role_scope — a role granted to an employee at a location (NULL = all locations),
 * optionally time-boxed (temporary elevation, SRD 2.0.3).
 */
const table = { schema: 'mastercreations', tableName: 'employee_role_scope' };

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
            references: { model: { schema: 'mastercreations', tableName: 'business_master' }, key: 'id' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          employee_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          role_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'NULL = all locations',
          },
          valid_from: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          valid_to: {
            type: Sequelize.DATE,
            allowNull: true,
            comment: 'NULL = no end',
          },
          granted_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          reason: {
            type: Sequelize.TEXT,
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


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_role_scope_employee_fkey',
        fields: ['business_id', 'employee_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_role_scope_role_fkey',
        fields: ['business_id', 'role_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'role_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_role_scope_location_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'employee_role_scope_employee_idx',
        fields: ['business_id', 'employee_master_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
