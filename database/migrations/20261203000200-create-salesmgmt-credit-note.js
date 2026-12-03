'use strict';

/**
 * salesmgmt.credit_note — store credit issued to a customer (returns or manual adjustments), redeemable as a payment (SRD 3.22).
 */
const table = { schema: 'salesmgmt', tableName: 'credit_note' };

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
          credit_note_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          credit_note_no: {
            type: Sequelize.STRING(30),
            allowNull: false,
          },
          customer_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          credit_note_date: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          reason: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          source_doc_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'manual',
          },
          source_doc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          balance: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          valid_until: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'open',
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
        name: 'credit_note_customer_master_id_fkey',
        fields: ['business_id', 'customer_master_id'],
        references: { table: { schema: 'customermgmt', tableName: 'customer_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'credit_note_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'credit_note_business_id_code_key',
        fields: ['business_id', 'credit_note_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'credit_note_no_key',
        fields: ['business_id', 'credit_note_no'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'credit_note_status_check',
        fields: ['status'],
        where: { status: ['open', 'redeemed', 'cancelled', 'expired'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'credit_note_source_check',
        fields: ['source_doc_type'],
        where: { source_doc_type: ['sales_return', 'manual', 'adjustment'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
