'use strict';

/**
 * salesmgmt.cashier_shift_tender — expected vs declared amount per payment mode at shift close (SRD 3.17).
 */
const table = { schema: 'salesmgmt', tableName: 'cashier_shift_tender' };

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
          cashier_shift_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          mode_of_payment_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          expected_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          declared_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          difference_amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          remarks: {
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
        },
        { transaction },
      );


      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'cashier_shift_tender_cashier_shift_id_fkey',
        fields: ['business_id', 'cashier_shift_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'cashier_shift' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'cashier_shift_tender_mode_of_payment_id_fkey',
        fields: ['business_id', 'mode_of_payment_id'],
        references: { table: { schema: 'accounts', tableName: 'mode_of_payment' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'cashier_shift_tender_mop_key',
        fields: ['business_id', 'cashier_shift_id', 'mode_of_payment_id'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
