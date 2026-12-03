'use strict';

/**
 * customermgmt.customer_master — customers (client CustomerMaster); credit customers get a ledger under Sundry Debtors.
 */
const table = { schema: 'customermgmt', tableName: 'customer_master' };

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
          customer_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          customer_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          customer_account_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          customer_phone: {
            type: Sequelize.STRING(16),
            allowNull: true,
          },
          customer_whatsapp: {
            type: Sequelize.STRING(16),
            allowNull: true,
          },
          customer_add1: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          customer_add2: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          customer_city: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          customer_pincode: {
            type: Sequelize.STRING(6),
            allowNull: true,
          },
          customer_state_code: {
            type: Sequelize.CHAR(2),
            allowNull: true,
            references: { model: { schema: 'main', tableName: 'central_data_state' }, key: 'state_code' },
            onUpdate: 'NO ACTION',
            onDelete: 'NO ACTION',
          },
          customer_gstin: {
            type: Sequelize.CHAR(15),
            allowNull: true,
          },
          customer_glos_lat: {
            type: Sequelize.DECIMAL(10, 7),
            allowNull: true,
          },
          customer_glos_lang: {
            type: Sequelize.DECIMAL(10, 7),
            allowNull: true,
          },
          customer_email: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          customer_type: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'retail',
            comment: 'retail, wholesale, b2b',
          },
          customer_allow_credit: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          customer_credit_limit: {
            type: Sequelize.DECIMAL(18, 2),
            allowNull: true,
          },
          customer_credit_days: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          customer_birthdate: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          customer_anniversary: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          customer_location_id: {
            type: Sequelize.UUID,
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
        name: 'customer_master_customer_account_id_fkey',
        fields: ['business_id', 'customer_account_id'],
        references: { table: { schema: 'accounts', tableName: 'accounts_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'customer_master_customer_location_id_fkey',
        fields: ['business_id', 'customer_location_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'customer_master_business_id_code_key',
        fields: ['business_id', 'customer_master_code'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'customer_master_phone_uq',
        unique: true,
        fields: ['business_id', 'customer_phone'],
        where: { customer_phone: { [Op.ne]: null } },
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'customer_master_gstin_uq',
        unique: true,
        fields: ['business_id', 'customer_gstin'],
        where: { customer_gstin: { [Op.ne]: null } },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'customer_master_customer_type_check',
        fields: ['customer_type'],
        where: { customer_type: ['retail', 'wholesale', 'b2b'] },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
