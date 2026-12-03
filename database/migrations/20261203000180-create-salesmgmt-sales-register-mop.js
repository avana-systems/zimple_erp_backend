'use strict';

/**
 * salesmgmt.sales_register_mop — payments against a bill, incl. split and later collections (client SalesRegisterMOP).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_register_mop' };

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
          sales_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          mode_of_payment_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          mop_account_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          mop_id_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          mop_amount_reference_no: {
            type: Sequelize.STRING(50),
            allowNull: true,
          },
          credit_note_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          cashier_shift_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          is_collection: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
            comment: 'Collected after the bill (credit settlement)',
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_mop_sales_register_id_fkey',
        fields: ['business_id', 'sales_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_mop_mode_of_payment_id_fkey',
        fields: ['business_id', 'mode_of_payment_id'],
        references: { table: { schema: 'accounts', tableName: 'mode_of_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_register_mop_cashier_shift_id_fkey',
        fields: ['business_id', 'cashier_shift_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'cashier_shift' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'sales_register_mop_bill_idx',
        fields: ['business_id', 'sales_register_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
