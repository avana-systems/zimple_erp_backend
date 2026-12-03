'use strict';

/**
 * inventorymgmt.barcode_label_template — label layouts for the barcode label designer (SRD 5.13).
 */
const table = { schema: 'inventorymgmt', tableName: 'barcode_label_template' };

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
          barcode_label_template_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          template_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          label_width_mm: {
            type: Sequelize.DECIMAL(6, 2),
            allowNull: false,
          },
          label_height_mm: {
            type: Sequelize.DECIMAL(6, 2),
            allowNull: false,
          },
          columns_per_row: {
            type: Sequelize.SMALLINT,
            allowNull: false,
            defaultValue: 1,
          },
          gap_mm: {
            type: Sequelize.DECIMAL(6, 2),
            allowNull: false,
            defaultValue: '2',
          },
          barcode_symbology: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'code128',
          },
          layout: {
            type: Sequelize.JSONB,
            allowNull: false,
          },
          is_default: {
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
        type: 'unique',
        name: 'barcode_label_template_business_id_code_key',
        fields: ['business_id', 'barcode_label_template_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'barcode_label_template_name_key',
        fields: ['business_id', 'template_name'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'barcode_label_template_symbology_check',
        fields: ['barcode_symbology'],
        where: { barcode_symbology: ['code128', 'ean13', 'ean8', 'qr', 'code39'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
