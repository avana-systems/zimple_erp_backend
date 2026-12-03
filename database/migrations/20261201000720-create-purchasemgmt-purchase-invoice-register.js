'use strict';

/**
 * purchasemgmt.purchase_invoice_register — the supplier's bill; moves stock unless its challan already did.
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_invoice_register' };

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
          purchase_invoice_register_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          financial_year: {
            type: Sequelize.STRING(9),
            allowNull: false,
            comment: 'Label, e.g. 2026-27',
          },
          purchase_invoice_no: {
            type: Sequelize.STRING(30),
            allowNull: true,
            comment: 'Supplier\'s bill number (unique per supplier and year)',
          },
          purchase_invoice_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          account_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
            comment: 'Supplier (accounts_master in Sundry Creditors)',
          },
          supplier_gstin: {
            type: Sequelize.CHAR(15),
            allowNull: true,
            comment: 'Snapshot at posting',
          },
          place_of_supply: {
            type: Sequelize.CHAR(2),
            allowNull: true,
            references: { model: { schema: 'main', tableName: 'central_data_state' }, key: 'state_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          is_inter_state: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'true = IGST, false = CGST + SGST',
          },
          purchase_order_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          purchase_challan_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          due_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
            comment: 'Bill date + supplier credit days',
          },
          bill_total: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
            comment: 'Sum of line totals',
          },
          taxable_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          cgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          sgst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          igst_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          cess_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          other_charges: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          other_discounts: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          freight: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          round_off: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          net_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: 0,
          },
          stock_posted: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'Whether this document moved stock',
          },
          remarks: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'draft',
          },
          posted_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          posted_by: {
            type: Sequelize.UUID,
            allowNull: true,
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
        name: 'purchase_invoice_register_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_financial_year_id_fkey',
        fields: ['business_id', 'financial_year_id'],
        references: { table: { schema: 'accounts', tableName: 'financial_year' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_account_master_id_fkey',
        fields: ['business_id', 'account_master_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'purchase_invoice_register_status_check',
        fields: ['status'],
        where: { status: ['draft', 'posted', 'cancelled'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'purchase_invoice_register_business_id_code_key',
        fields: ['business_id', 'purchase_invoice_register_code'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'purchase_invoice_register_supplier_idx',
        fields: ['business_id', 'account_master_id', 'purchase_invoice_date'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_purchase_order_register_id_fkey',
        fields: ['business_id', 'purchase_order_register_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_order_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_invoice_register_purchase_challan_register_id_fkey',
        fields: ['business_id', 'purchase_challan_register_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_challan_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'purchase_invoice_register_supplier_bill_uq',
        unique: true,
        fields: ['business_id', 'account_master_id', 'financial_year_id', 'purchase_invoice_no'],
        where: { status: { [Op.ne]: 'cancelled' } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
