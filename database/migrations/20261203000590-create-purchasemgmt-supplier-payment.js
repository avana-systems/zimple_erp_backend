'use strict';

/**
 * purchasemgmt.supplier_payment — payments made to suppliers, allocated to invoices.
 */
const table = { schema: 'purchasemgmt', tableName: 'supplier_payment' };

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
          supplier_payment_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          payment_no: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          payment_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          account_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          financial_year_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year: {
            type: Sequelize.STRING(9),
            allowNull: false,
          },
          amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          mode_of_payment_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          reference_no: {
            type: Sequelize.STRING(50),
            allowNull: true,
          },
          remarks: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'posted',
          },
          cancelled_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          cancelled_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          cancel_reason: {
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
        name: 'supplier_payment_account_master_id_fkey',
        fields: ['business_id', 'account_master_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_payment_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_payment_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_payment_mode_of_payment_id_fkey',
        fields: ['business_id', 'mode_of_payment_id'],
        references: { table: { schema: 'accounts', tableName: 'mode_of_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'supplier_payment_business_id_code_key',
        fields: ['business_id', 'supplier_payment_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'supplier_payment_status_check',
        fields: ['status'],
        where: { status: ['posted', 'cancelled'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
