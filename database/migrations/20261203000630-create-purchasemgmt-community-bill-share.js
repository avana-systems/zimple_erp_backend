'use strict';

/**
 * purchasemgmt.community_bill_share — a sales bill shared by code / QR so the buyer can import it as a purchase (Community Bill Sharing).
 */
const table = { schema: 'purchasemgmt', tableName: 'community_bill_share' };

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
          share_code: {
            type: Sequelize.STRING(16),
            allowNull: false,
          },
          sales_register_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          seller_gstin: {
            type: Sequelize.CHAR(15),
            allowNull: true,
          },
          buyer_gstin: {
            type: Sequelize.CHAR(15),
            allowNull: true,
          },
          payload: {
            type: Sequelize.JSONB,
            allowNull: false,
          },
          expires_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'active',
          },
          imported_by_business_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          imported_purchase_invoice_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          imported_at: {
            type: Sequelize.DATE,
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
        name: 'community_bill_share_sales_register_id_fkey',
        fields: ['business_id', 'sales_register_id'],
        references: { table: { schema: 'salesmgmt', tableName: 'sales_register' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'community_bill_share_code_uq',
        unique: true,
        fields: ['share_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'community_bill_share_status_check',
        fields: ['status'],
        where: { status: ['active', 'imported', 'revoked'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
