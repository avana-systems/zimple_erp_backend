'use strict';

/**
 * main.central_data_product_pool — common product pool shared by all businesses (SRD 5.11): search and import ready-made items.
 */
const table = { schema: 'main', tableName: 'central_data_product_pool' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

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
          product_pool_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            unique: true,
          },
          barcode: {
            type: Sequelize.STRING(64),
            allowNull: true,
          },
          product_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          brand_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          company_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          category_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          unit_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          hsn_code: {
            type: Sequelize.STRING(8),
            allowNull: true,
          },
          gst_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          pack_size: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          contributed_by_business_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          is_verified: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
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
          updated_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('now'),
          },
        },
        { transaction },
      );


      await queryInterface.addIndex(table, {
        name: 'central_data_product_pool_barcode_uq',
        unique: true,
        fields: ['barcode'],
        where: { barcode: { [Op.ne]: null } },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'central_data_product_pool_name_idx',
        fields: ['product_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
