'use strict';

/**
 * salesmgmt.cash_drawer_movement — cash in / out / no-sale drawer opens during a shift.
 */
const table = { schema: 'salesmgmt', tableName: 'cash_drawer_movement' };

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
          movement_type: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          amount: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: false,
            defaultValue: '0',
          },
          reason: {
            type: Sequelize.TEXT,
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
        name: 'cash_drawer_movement_cashier_shift_id_fkey',
        fields: ['business_id', 'cashier_shift_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'cashier_shift' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'cash_drawer_movement_type_check',
        fields: ['movement_type'],
        where: { movement_type: ['cash_in', 'cash_out', 'drawer_open'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
