'use strict';

/**
 * purchasemgmt.supplier_quotation_register — suppliers' price quotes, compared side by side (SRD 4.14).
 */
const table = { schema: 'purchasemgmt', tableName: 'supplier_quotation_register' };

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
          supplier_quotation_register_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          quotation_no: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          quotation_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          valid_until: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          account_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          purchase_requisition_register_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          delivery_days: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          payment_terms: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          freight: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          remarks: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'received',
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
        name: 'supplier_quotation_register_account_master_id_fkey',
        fields: ['business_id', 'account_master_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_quotation_register_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_quotation_register_purchase_requisition_register_id_fk',
        fields: ['business_id', 'purchase_requisition_register_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'purchase_requisition_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'supplier_quotation_register_business_id_code_key',
        fields: ['business_id', 'supplier_quotation_register_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'supplier_quotation_register_status_check',
        fields: ['status'],
        where: { status: ['received', 'selected', 'rejected', 'cancelled'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
