'use strict';

/**
 * mastercreations.location_master — a store, warehouse or office of a business (client LocationMaster; LOKA core.branch).
 * Linked to its legal entity, optional GSTIN and location type.
 */
const table = { schema: 'mastercreations', tableName: 'location_master' };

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
          location_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          location_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          location_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          legal_entity_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          gst_registration_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          email: {
            type: Sequelize.CITEXT,
            allowNull: true,
          },
          phone: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          whatsapp: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          address: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          city: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          pin: {
            type: Sequelize.STRING(6),
            allowNull: true,
          },
          district: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          state_code: {
            type: Sequelize.CHAR(2),
            allowNull: false,
            references: { model: { schema: 'main', tableName: 'central_data_state' }, key: 'state_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          country: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'India',
          },
          negative_stock_policy: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'Overrides the business policy when set',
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
        name: 'location_master_location_type_fkey',
        fields: ['business_id', 'location_type_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_type' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'location_master_legal_entity_fkey',
        fields: ['business_id', 'legal_entity_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'legal_entity_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'location_master_gst_registration_fkey',
        fields: ['business_id', 'gst_registration_id'],
        references: { table: { schema: 'mastercreations', tableName: 'gst_registration' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'location_master_business_id_location_master_code_key',
        fields: ['business_id', 'location_master_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'location_master_business_id_location_name_key',
        fields: ['business_id', 'location_name'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
