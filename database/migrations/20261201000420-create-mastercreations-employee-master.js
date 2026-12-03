'use strict';

/**
 * mastercreations.employee_master — a staff member and their login (client EmployeeMaster).
 * Bank account number is AES-256-GCM encrypted; personal fields are hidden without the sensitive-view permission.
 */
const table = { schema: 'mastercreations', tableName: 'employee_master' };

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
          employee_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          first_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          middle_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          last_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          mobile: {
            type: Sequelize.STRING(15),
            allowNull: true,
            comment: 'E.164',
          },
          whatsapp: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          email: {
            type: Sequelize.CITEXT,
            allowNull: true,
          },
          date_of_birth: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          gender: {
            type: Sequelize.TEXT,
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
          current_address: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          spouse_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          spouse_mobile_number: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          father_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          father_mobile_number: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          mother_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          mother_mobile_number: {
            type: Sequelize.STRING(15),
            allowNull: true,
          },
          username: {
            type: Sequelize.CITEXT,
            allowNull: false,
            comment: 'Staff login, unique per business',
          },
          password_hash: {
            type: Sequelize.TEXT,
            allowNull: true,
            comment: 'bcrypt, cost 12',
          },
          bank_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          bank_acc_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          bank_acc_num_enc: {
            type: Sequelize.BLOB,
            allowNull: true,
            comment: 'AES-256-GCM',
          },
          bank_acc_last4: {
            type: Sequelize.CHAR(4),
            allowNull: true,
          },
          bank_ifsc_code: {
            type: Sequelize.STRING(11),
            allowNull: true,
          },
          location_master_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Home location',
          },
          department: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          designation: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          employment_type: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          joining_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          exit_date: {
            type: Sequelize.DATEONLY,
            allowNull: true,
          },
          reporting_to_id: {
            type: Sequelize.UUID,
            allowNull: true,
            comment: 'Another employee_master id',
          },
          status: {
            type: Sequelize.TEXT,
            allowNull: false,
            defaultValue: 'active',
          },
          failed_login_count: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          locked_until: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          password_changed_at: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          last_login_at: {
            type: Sequelize.DATE,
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
        name: 'employee_master_location_fkey',
        fields: ['business_id', 'location_master_id'],
        references: { table: { schema: 'mastercreations', tableName: 'location_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'foreign key',
        name: 'employee_master_reporting_to_fkey',
        fields: ['business_id', 'reporting_to_id'],
        references: { table: { schema: 'mastercreations', tableName: 'employee_master' }, fields: ['business_id', 'id'] },
        onUpdate: 'NO ACTION',
        onDelete: 'NO ACTION',
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'employee_master_status_check',
        fields: ['status'],
        where: { status: ['active', 'inactive', 'exited'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'employee_master_gender_check',
        fields: ['gender'],
        where: { gender: ['male', 'female', 'other'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'employee_master_employment_type_check',
        fields: ['employment_type'],
        where: { employment_type: ['full_time', 'part_time', 'contract', 'intern'] },
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'employee_master_business_id_employee_master_code_key',
        fields: ['business_id', 'employee_master_code'],
        transaction,
      });

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'employee_master_business_id_username_key',
        fields: ['business_id', 'username'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'employee_master_mobile_uq',
        unique: true,
        fields: ['business_id', 'mobile'],
        where: { mobile: { [Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
