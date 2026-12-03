'use strict';

/**
 * salesmgmt.sales_register — POS / sales bill (client SalesRegister). Posted on save; void = cancel with stock reversal.
 */
const table = { schema: 'salesmgmt', tableName: 'sales_register' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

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
          sales_register_code: {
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
          sales_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          bill_num: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          customer_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          customer_phone: {
            type: Sequelize.STRING(16),
            allowNull: true,
          },
          customer_gstin: {
            type: Sequelize.CHAR(15),
            allowNull: true,
          },
          place_of_supply: {
            type: Sequelize.CHAR(2),
            allowNull: true,
          },
          is_inter_state: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          sale_date_time: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          business_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          sales_agent_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          price_includes_tax: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          bill_total: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          discount_total: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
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
          other_charges: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          other_discounts: {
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
          paid_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          balance_due: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          change_returned: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          payment_status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'paid',
          },
          is_sales_life_cycle_complete: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          source_doc_type: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          source_doc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          stock_posted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          client_bill_uuid: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Offline idempotency key',
          },
          offline_created_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          sync_flagged: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          reprint_count: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          last_printed_at: {
            type: Sequelize.DATE,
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
        name: 'sales_register_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_counter_master_id_fkey',
        fields: ['business_id', 'counter_master_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'counter_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_cashier_shift_id_fkey',
        fields: ['business_id', 'cashier_shift_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'cashier_shift' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_sales_type_id_fkey',
        fields: ['business_id', 'sales_type_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_type' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_sales_agent_master_id_fkey',
        fields: ['business_id', 'sales_agent_master_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_agent_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_register_business_id_code_key',
        fields: ['business_id', 'sales_register_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'sales_register_bill_num_key',
        fields: ['business_id', 'financial_year_id', 'bill_num'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'sales_register_client_uuid_uq',
        unique: true,
        fields: ['business_id', 'client_bill_uuid'],
        where: { client_bill_uuid: { [Op.ne]: null } },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'sales_register_location_date_idx',
        fields: ['business_id', 'location_master_id', 'business_date'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'sales_register_customer_idx',
        fields: ['business_id', 'customer_master_id'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'sales_register_status_check',
        fields: ['status'],
        where: { status: ['posted', 'cancelled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'sales_register_payment_status_check',
        fields: ['payment_status'],
        where: { payment_status: ['paid', 'partial', 'unpaid'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
