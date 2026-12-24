'use strict';

/**
 * mastercreations.employee_document — "Documents & KYC Uploads" of the Add / Edit Employee screen: one current file per
 * employee and document type (ID proof, address proof, bank passbook / cancelled cheque). Files live in private media
 * storage, S3 folders employee-documents/<business>/<employee>/<slot>/; storage_key never leaves the server.
 */
const table = { schema: 'mastercreations', tableName: 'employee_document' };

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
          employee_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          document_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'id_proof | address_proof | bank_proof',
          },
          document_kind: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'aadhaar, pan, passport, utility_bill, voter_id, driving_license, passbook, cancelled_cheque, other',
          },
          storage_key: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'Private media key employee-documents/<business_id>/<employee_id>/<id-proof|address-proof|bank-proof>/<uuid>.<ext>',
          },
          mime_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            comment: 'From the file bytes: application/pdf, image/jpeg or image/png',
          },
          file_size: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          original_name: {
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
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          updated_by: {
            type: Sequelize.UUID,
            allowNull: true,
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_document_employee_master_id_fkey',
        fields: ['business_id', 'employee_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'CASCADE',
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'employee_document_document_type_check',
        fields: ['document_type'],
        where: { document_type: ['id_proof', 'address_proof', 'bank_proof'] },
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'employee_document_employee_type_key',
        fields: ['business_id', 'employee_master_id', 'document_type'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
