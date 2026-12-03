'use strict';

/**
 * mastercreations.legal_entity_master — a company with its own books and PAN (LOKA core.legal_entity).
 */
const table = { schema: 'mastercreations', tableName: 'legal_entity_master' };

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
          legal_entity_master_code: {
            type: Sequelize.INTEGER,
            allowNull: false,
            comment: 'Running number per business',
          },
          legal_name: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          trade_name: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          pan: {
            type: Sequelize.CHAR(10),
            allowNull: true,
          },
          cin: {
            type: Sequelize.STRING(21),
            allowNull: true,
            comment: 'Corporate Identification Number',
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
        name: 'legal_entity_master_business_id_legal_entity_master_code_key',
        fields: ['business_id', 'legal_entity_master_code'],
        transaction,
      });

      await queryInterface.addIndex(table, {
        name: 'legal_entity_master_pan_uq',
        unique: true,
        fields: ['business_id', 'pan'],
        where: { pan: { [Op.ne]: null } },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
