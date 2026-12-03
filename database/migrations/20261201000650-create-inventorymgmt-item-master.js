'use strict';

/**
 * inventorymgmt.item_master — a stock item (client ItemMaster). Prices live on its child-barcode lots.
 */
const table = { schema: 'inventorymgmt', tableName: 'item_master' };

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
          item_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          item_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          item_print_name: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'Name printed on bills and labels',
          },
          item_alias: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'Search alias / local name',
          },
          item_master_product_code: {
            type: Sequelize.STRING(40),
            allowNull: true,
            comment: 'SKU / product code, unique when set',
          },
          item_unit_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_size: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: true,
            comment: 'Pack size in item_unit',
          },
          item_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_category_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_group_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_sub_group_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_brand_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_hsn_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          item_tax_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          item_case_size: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: true,
            comment: 'Units per case',
          },
          item_shelf: {
            type: Sequelize.STRING(30),
            allowNull: true,
            comment: 'Shelf / rack label (client item_shell)',
          },
          item_desc: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          item_default_mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_default_sales_rate: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          item_is_batch_tracked: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          item_is_expiry_tracked: {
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
        name: 'item_master_item_unit_id_fkey',
        fields: ['business_id', 'item_unit_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_unit' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_type_id_fkey',
        fields: ['business_id', 'item_type_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_type' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_category_id_fkey',
        fields: ['business_id', 'item_category_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_category' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_group_id_fkey',
        fields: ['business_id', 'item_group_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_group' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_sub_group_id_fkey',
        fields: ['business_id', 'item_sub_group_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_sub_group' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_brand_id_fkey',
        fields: ['business_id', 'item_brand_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_brand' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_hsn_id_fkey',
        fields: ['business_id', 'item_hsn_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_hsn' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'item_master_item_tax_master_id_fkey',
        fields: ['business_id', 'item_tax_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_tax_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'item_master_business_id_item_master_code_key',
        fields: ['business_id', 'item_master_code'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'item_master_product_code_uq',
        unique: true,
        fields: ['business_id', 'item_master_product_code'],
        where: { item_master_product_code: { [Op.ne]: null } },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'item_master_name_idx',
        fields: ['business_id', 'item_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
