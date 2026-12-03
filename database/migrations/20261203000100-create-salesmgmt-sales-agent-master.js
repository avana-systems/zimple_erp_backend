'use strict';

/**
 * salesmgmt.sales_agent_master — sales agents / salesmen earning commission (SRD 3.15).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_agent_master' };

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
          sales_agent_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          sales_agent_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          sales_agent_phone: {
            type: Sequelize.STRING(16),
            allowNull: true,
          },
          commission_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          commission_basis: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'taxable',
            comment: 'taxable or net',
          },
          employee_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          about: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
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
            allowNull: true,
            comment: 'owner or employee id',
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          version: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
            comment: 'Optimistic locking',
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_agent_master_business_id_sales_agent_master_code_key',
        fields: ['business_id', 'sales_agent_master_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_agent_master_business_id_sales_agent_name_key',
        fields: ['business_id', 'sales_agent_name'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_agent_master_employee_master_id_fkey',
        fields: ['business_id', 'employee_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'sales_agent_master_commission_basis_check',
        fields: ['commission_basis'],
        where: { commission_basis: ['taxable', 'net'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
