'use strict';

/** customermgmt.loyalty_setting — one row per business: how loyalty points are earned and what they are worth. */
const table = { schema: 'customermgmt', tableName: 'loyalty_setting' };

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
          is_enabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          points_per_100: {
            type: Sequelize.DECIMAL(10, 2),
            allowNull: false,
            defaultValue: 1,
            comment: 'Points earned per ₹100 of bill value not paid with points (fractions are dropped)',
          },
          point_value: {
            type: Sequelize.DECIMAL(10, 2),
            allowNull: false,
            defaultValue: 1,
            comment: 'Rupees one point is worth when redeemed at billing',
          },
          birthday_multiplier: {
            type: Sequelize.DECIMAL(5, 2),
            allowNull: false,
            defaultValue: 2,
            comment: 'Earn multiplier on the customer\'s birthday (2 = double points)',
          },
          min_redeem_points: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 100,
            comment: 'Smallest balance a customer must have to redeem',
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
          version: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
        },
        { transaction },
      );

      await queryInterface.addConstraint(table, {
        type: 'unique',
        name: 'loyalty_setting_business_id_key',
        fields: ['business_id'],
        transaction,
      });
      await queryInterface.addConstraint(table, {
        type: 'check',
        name: 'loyalty_setting_amounts_check',
        fields: ['points_per_100', 'point_value', 'birthday_multiplier', 'min_redeem_points'],
        where: {
          points_per_100: { [Op.gte]: 0 },
          point_value: { [Op.gt]: 0 },
          birthday_multiplier: { [Op.gte]: 1 },
          min_redeem_points: { [Op.gte]: 0 },
        },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(table);
  },
};
