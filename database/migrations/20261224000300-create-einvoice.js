'use strict';

/**
 * GST e-invoicing through the IRP (Invoice Registration Portal):
 * - salesmgmt.sales_return_register: einvoice_status, irn, irn_ack_no, irn_ack_date, signed_qr_code — the return is the GST
 *   credit note (document type CRN) and needs its own IRN when the original invoice is e-invoiced.
 * - salesmgmt.sales_register + sales_return_register: irn_cancelled_at, irn_cancel_reason (IRN cancellation, within 24 hours).
 * - mastercreations.gst_registration: einvoice_username, einvoice_password_enc — the GSTIN's API user on the e-invoice portal
 *   (password AES-256-GCM encrypted with ENCRYPTION_KEY).
 * - salesmgmt.einvoice_log: every call to the IRP (generate / cancel / fetch / auth) with its request, response and outcome.
 */
const bill = { schema: 'salesmgmt', tableName: 'sales_register' };
const ret = { schema: 'salesmgmt', tableName: 'sales_return_register' };
const gst = { schema: 'mastercreations', tableName: 'gst_registration' };
const log = { schema: 'salesmgmt', tableName: 'einvoice_log' };
const STATUSES = ['not_applicable', 'pending', 'generated', 'failed', 'cancelled'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (table, name, spec) => queryInterface.addColumn(table, name, spec, { transaction });

      await add(ret, 'einvoice_status', { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'not_applicable', comment: STATUSES.join(' | ') });
      await add(ret, 'irn', { type: Sequelize.STRING(64), allowNull: true });
      await add(ret, 'irn_ack_no', { type: Sequelize.STRING(20), allowNull: true });
      await add(ret, 'irn_ack_date', { type: Sequelize.DATE, allowNull: true });
      await add(ret, 'signed_qr_code', { type: Sequelize.TEXT, allowNull: true });
      for (const table of [bill, ret]) {
        await add(table, 'irn_cancelled_at', { type: Sequelize.DATE, allowNull: true });
        await add(table, 'irn_cancel_reason', { type: Sequelize.TEXT, allowNull: true });
      }
      await queryInterface.addConstraint(ret, {
        type: 'check',
        name: 'sales_return_register_einvoice_status_check',
        fields: ['einvoice_status'],
        where: { einvoice_status: STATUSES },
        transaction,
      });
      await queryInterface.addIndex(ret, {
        name: 'sales_return_register_einvoice_pending_idx',
        fields: ['business_id', 'location_master_id'],
        where: { einvoice_status: ['pending', 'failed'] },
        transaction,
      });

      await add(gst, 'einvoice_username', { type: Sequelize.STRING(60), allowNull: true, comment: 'E-invoice portal API user of this GSTIN' });
      await add(gst, 'einvoice_password_enc', { type: Sequelize.BLOB, allowNull: true, comment: 'AES-256-GCM [iv|tag|ciphertext] with ENCRYPTION_KEY' });

      await queryInterface.createTable(
        log,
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
          gstin: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          source_doc_type: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'sales_register | sales_return; null for auth checks',
          },
          source_doc_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          doc_no: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          action: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'generate | cancel | fetch | auth',
          },
          provider: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'success | failed | dry_run',
          },
          irn: {
            type: Sequelize.STRING(64),
            allowNull: true,
          },
          request_payload: {
            type: Sequelize.JSONB,
            allowNull: true,
            comment: 'Plain (unencrypted) e-invoice JSON sent; no credentials',
          },
          response: {
            type: Sequelize.JSONB,
            allowNull: true,
          },
          error_code: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          error_message: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          duration_ms: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal('now()'),
          },
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'owner or employee id; null for the scheduler',
          },
        },
        { transaction },
      );
      await queryInterface.addConstraint(log, {
        type: 'check',
        name: 'einvoice_log_action_check',
        fields: ['action'],
        where: { action: ['generate', 'cancel', 'fetch', 'auth'] },
        transaction,
      });
      await queryInterface.addConstraint(log, {
        type: 'check',
        name: 'einvoice_log_status_check',
        fields: ['status'],
        where: { status: ['success', 'failed', 'dry_run'] },
        transaction,
      });
      await queryInterface.addIndex(log, { name: 'einvoice_log_doc_idx', fields: ['business_id', 'source_doc_type', 'source_doc_id', 'created_at'], transaction });
      await queryInterface.addIndex(log, { name: 'einvoice_log_recent_idx', fields: ['business_id', 'created_at'], transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable(log, { transaction });
      await queryInterface.removeColumn(gst, 'einvoice_password_enc', { transaction });
      await queryInterface.removeColumn(gst, 'einvoice_username', { transaction });
      for (const table of [bill, ret]) {
        await queryInterface.removeColumn(table, 'irn_cancel_reason', { transaction });
        await queryInterface.removeColumn(table, 'irn_cancelled_at', { transaction });
      }
      await queryInterface.removeIndex(ret, 'sales_return_register_einvoice_pending_idx', { transaction });
      await queryInterface.removeConstraint(ret, 'sales_return_register_einvoice_status_check', { transaction });
      for (const col of ['signed_qr_code', 'irn_ack_date', 'irn_ack_no', 'irn', 'einvoice_status']) await queryInterface.removeColumn(ret, col, { transaction });
    });
  },
};
