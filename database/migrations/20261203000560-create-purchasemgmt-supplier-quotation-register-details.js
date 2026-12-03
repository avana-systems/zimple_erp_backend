'use strict';

/**
 * purchasemgmt.supplier_quotation_register_details — quoted lines.
 */
const table = { schema: 'purchasemgmt', tableName: 'supplier_quotation_register_details' };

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
          supplier_quotation_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          line_no: {
            type: Sequelize.SMALLINT,
            allowNull: false,
          },
          item_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          quoted_qty: {
            type: Sequelize.DECIMAL(18, 3),
            allowNull: false,
            defaultValue: '0',
          },
          rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: false,
          },
          discount_pct: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          gst_rate: {
            type: Sequelize.DECIMAL(7, 4),
            allowNull: false,
            defaultValue: '0',
          },
          net_rate: {
            type: Sequelize.DECIMAL(18, 4),
            allowNull: false,
            comment: 'rate less discount',
          },
          mrp: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          is_selected: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          purchase_requisition_register_details_id: {
            type: Sequelize.UUID,
            allowNull: true,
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
        name: 'supplier_quotation_register_details_supplier_quotation_register',
        fields: ['business_id', 'supplier_quotation_register_id'],
        references: { table: { schema: 'purchasemgmt', tableName: 'supplier_quotation_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'supplier_quotation_register_details_item_master_id_fkey',
        fields: ['business_id', 'item_master_id'],
        references: { table: { schema: 'inventorymgmt', tableName: 'item_master' }, fields: ['business_id', 'id'] },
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
