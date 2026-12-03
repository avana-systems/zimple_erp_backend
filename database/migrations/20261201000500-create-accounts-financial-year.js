'use strict';

/**
 * accounts.financial_year — financial year per legal entity, e.g. 2026-27 (Apr-Mar).
 * books_begin_date = first date with entries (opening balances are dated the day before).
 */
const table = { schema: 'accounts', tableName: 'financial_year' };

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
          financial_year_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          legal_entity_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          fy_label: {
            type: Sequelize.STRING(9),
            allowNull: false,
            comment: 'e.g. 2026-27',
          },
          start_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          end_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          books_begin_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'open',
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
        type: 'foreign key',
        name: 'financial_year_legal_entity_fkey',
        fields: ['business_id', 'legal_entity_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'legal_entity_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'financial_year_status_check',
        fields: ['status'],
        where: { status: ['open', 'closed'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'financial_year_business_id_financial_year_code_key',
        fields: ['business_id', 'financial_year_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'financial_year_legal_entity_start_key',
        fields: ['business_id', 'legal_entity_master_id', 'start_date'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
