'use strict';

/**
 * salesmgmt.sales_return_register — customer returns against a bill (client SalesReturnRegister).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_return_register' };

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
          sales_return_register_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          counter_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          cashier_shift_id: {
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
          sales_return_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          sales_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          bill_num: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          return_bill_num: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          sale_return_date_time: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          business_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          is_inter_state: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          place_of_supply: {
            type: Sequelize.CHAR(2),
            allowNull: true,
          },
          taxable_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          cgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          sgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          igst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          cess_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          round_off: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          total_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          refund_method: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'cash',
          },
          mop_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          mop_acc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          refunded_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          credit_note_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          comments: {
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
        name: 'sales_return_register_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_sales_return_type_id_fkey',
        fields: ['business_id', 'sales_return_type_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_return_type' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_sales_register_id_fkey',
        fields: ['business_id', 'sales_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_cashier_shift_id_fkey',
        fields: ['business_id', 'cashier_shift_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'cashier_shift' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_credit_note_id_fkey',
        fields: ['business_id', 'credit_note_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'credit_note' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_return_register_business_id_code_key',
        fields: ['business_id', 'sales_return_register_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_return_register_no_key',
        fields: ['business_id', 'financial_year_id', 'return_bill_num'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'sales_return_register_status_check',
        fields: ['status'],
        where: { status: ['posted', 'cancelled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'sales_return_register_refund_method_check',
        fields: ['refund_method'],
        where: { refund_method: ['cash', 'original_mop', 'credit_note', 'bank', 'none'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
