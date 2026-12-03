'use strict';

/**
 * mastercreations.gst_registration — one GSTIN per state for a legal entity; e-invoice and e-way bill switches.
 */
const table = { schema: 'mastercreations', tableName: 'gst_registration' };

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
          gst_registration_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          legal_entity_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          gstin: {
            type: Sequelize.CHAR(15),
            allowNull: false,
          },
          state_code: {
            type: Sequelize.CHAR(2),
            allowNull: false,
            references: { model: { schema: 'main', tableName: 'central_data_state' }, key: 'state_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          registration_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'regular',
          },
          einvoice_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          ewaybill_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          effective_from: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          effective_to: {
            type: Sequelize.DATEONLY,
            allowNull: true,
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
        name: 'gst_registration_legal_entity_fkey',
        fields: ['business_id', 'legal_entity_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'legal_entity_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'gst_registration_registration_type_check',
        fields: ['registration_type'],
        where: { registration_type: ['regular', 'composition', 'sez_unit', 'sez_developer', 'casual', 'non_resident'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'gst_registration_business_id_gst_registration_code_key',
        fields: ['business_id', 'gst_registration_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'gst_registration_business_id_gstin_key',
        fields: ['business_id', 'gstin'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'gst_registration_one_active_per_state_uq',
        unique: true,
        fields: ['business_id', 'legal_entity_master_id', 'state_code'],
        where: { is_active: true },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
