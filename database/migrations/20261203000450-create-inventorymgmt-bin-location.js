'use strict';

/**
 * inventorymgmt.bin_location — warehouse bins / shelves of a location (SRD 5.32).
 */
const table = { schema: 'inventorymgmt', tableName: 'bin_location' };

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
          bin_location_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          bin_code: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          zone: {
            type: Sequelize.STRING(30),
            allowNull: true,
          },
          aisle: {
            type: Sequelize.STRING(20),
            allowNull: true,
          },
          rack: {
            type: Sequelize.STRING(20),
            allowNull: true,
          },
          shelf: {
            type: Sequelize.STRING(20),
            allowNull: true,
          },
          about: {
            type: Sequelize.TEXT,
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
        type: 'unique',
        name: 'bin_location_business_id_bin_location_code_key',
        fields: ['business_id', 'bin_location_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'bin_location_location_master_id_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'bin_location_location_code_key',
        fields: ['business_id', 'location_master_id', 'bin_code'],
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
