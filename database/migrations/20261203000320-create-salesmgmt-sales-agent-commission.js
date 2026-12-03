'use strict';

/**
 * salesmgmt.sales_agent_commission — commission accrued per bill / return (SRD 3.16).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_agent_commission' };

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
          sales_agent_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          sales_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          sales_return_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          business_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          commission_base: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          commission_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          commission_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
            comment: 'Negative for returns',
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'accrued',
          },
          paid_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          paid_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          paid_reference: {
            type: Sequelize.STRING(50),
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
        name: 'sales_agent_commission_sales_agent_master_id_fkey',
        fields: ['business_id', 'sales_agent_master_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_agent_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_agent_commission_sales_register_id_fkey',
        fields: ['business_id', 'sales_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_agent_commission_sales_return_register_id_fkey',
        fields: ['business_id', 'sales_return_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_return_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'sales_agent_commission_status_check',
        fields: ['status'],
        where: { status: ['accrued', 'paid', 'cancelled'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
