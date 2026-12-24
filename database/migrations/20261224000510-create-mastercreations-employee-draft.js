'use strict';

/**
 * mastercreations.employee_draft — "Save as Draft" on the Add / Edit Employee screen: the form as typed (unvalidated),
 * private to whoever saved it. The server drops password and bank account number before storing (never kept in a draft).
 */
const table = { schema: 'mastercreations', tableName: 'employee_draft' };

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
            allowNull: true,
            comment: 'Employee being edited; null for a new employee',
          },
          draft_title: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'Label for the drafts list (defaults to the typed name)',
          },
          payload: {
            type: Sequelize.JSONB,
            allowNull: false,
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
          created_by: {
            type: Sequelize.UUID,
            allowNull: false,
            comment: 'owner or employee id; drafts are visible only to them',
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_draft_employee_master_id_fkey',
        fields: ['business_id', 'employee_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addIndex(table, {
        name: 'employee_draft_owner_idx',
        fields: ['business_id', 'created_by', 'updated_at'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
