'use strict';

/**
 * salesmgmt.sales_return_register_mop — refunds paid out (client SalesReturnRegisterMOP); the refund register (SRD 3.06).
 */
const table = { schema: 'salesmgmt', tableName: 'sales_return_register_mop' };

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
          sales_return_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          mode_of_payment_id: {
            type: Sequelize.UUID,
            allowNull: true,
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
          is_redeemed: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          cashier_shift_id: {
            type: Sequelize.UUID,
            allowNull: true,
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
        name: 'sales_return_register_mop_sales_return_register_id_fkey',
        fields: ['business_id', 'sales_return_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_return_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_mop_mode_of_payment_id_fkey',
        fields: ['business_id', 'mode_of_payment_id'],
        references: { table: { schema: 'accounts', tableName: 'mode_of_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'sales_return_register_mop_cashier_shift_id_fkey',
        fields: ['business_id', 'cashier_shift_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'cashier_shift' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
