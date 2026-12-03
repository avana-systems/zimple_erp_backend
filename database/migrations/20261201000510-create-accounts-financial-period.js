'use strict';

/**
 * accounts.financial_period — a month inside a financial year; open, soft-closed or locked against back-dated entries.
 */
const table = { schema: 'accounts', tableName: 'financial_period' };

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
          financial_year_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          period_no: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            comment: '1 = first month of the year',
          },
          start_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          end_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'open',
          },
          locked_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          locked_at: {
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
        type: 'foreign key',
        name: 'financial_period_financial_year_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'financial_period_status_check',
        fields: ['status'],
        where: { status: ['open', 'soft_closed', 'locked'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'financial_period_year_period_no_key',
        fields: ['business_id', 'financial_year_id', 'period_no'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
