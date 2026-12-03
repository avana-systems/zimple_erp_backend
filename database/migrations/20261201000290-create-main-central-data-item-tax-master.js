'use strict';

/**
 * main.central_data_item_tax_master — GST slabs (client CentralDataItemTaxMaster).
 */
const table = { schema: 'main', tableName: 'central_data_item_tax_master' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        table,
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          item_tax_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          item_tax_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          item_tax_symbol: {
            type: Sequelize.STRING(20),
            allowNull: false,
          },
          item_tax_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            comment: 'Total GST %; split into CGST+SGST or IGST at billing',
          },
          item_cess_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: 0,
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
        },
        { transaction },
      );

    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
