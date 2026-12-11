'use strict';

/**
 * purchasemgmt.purchase_bill_pending — "Hold Bill (F6)" / "Recall Held Bills" on the Purchase Invoice entry screen.
 * A held bill is the entry form as typed (payload, unvalidated: the supplier's bill number may still be missing),
 * keyed by a client-generated pending_bill_ref like sales_bill_pending. Summary columns feed the recall list.
 */
const table = { schema: 'purchasemgmt', tableName: 'purchase_bill_pending' };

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
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
          pending_bill_ref: { type: Sequelize.UUID, allowNull: false, comment: 'Client-generated key of the held bill' },
          pending_bill_name: { type: Sequelize.TEXT, allowNull: true },
          location_master_id: { type: Sequelize.UUID, allowNull: false },
          account_master_id: { type: Sequelize.UUID, allowNull: true, comment: 'Supplier, when already chosen' },
          purchase_invoice_no: { type: Sequelize.STRING(30), allowNull: true },
          line_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          total_qty: { type: Sequelize.DECIMAL(18, 3), allowNull: false, defaultValue: 0 },
          approx_total: { type: Sequelize.DECIMAL(18, 2), allowNull: false, defaultValue: 0, comment: 'Σ qty × rate − discount, before tax' },
          payload: { type: Sequelize.JSONB, allowNull: false },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('now') },
          created_by: { type: Sequelize.UUID, allowNull: true },
          updated_by: { type: Sequelize.UUID, allowNull: true },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_bill_pending_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'purchase_bill_pending_account_master_id_fkey',
        fields: ['business_id', 'account_master_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });
      await queryInterface.addIndex(table, { name: 'purchase_bill_pending_ref_uq', unique: true, fields: ['business_id', 'pending_bill_ref'], transaction });
      await queryInterface.addIndex(table, { name: 'purchase_bill_pending_location_idx', fields: ['business_id', 'location_master_id', 'updated_at'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
