'use strict';

/**
 * Payment mode "Loyalty Points" (mop_code 8): added to central data and copied into every existing business
 * that does not have it yet. New businesses get it at registration with the other payment modes.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_mode_of_payment (mop_code, mop_name, mop_type, mop_commission_rate)
         VALUES (8, 'Loyalty Points', 'loyalty_points', 0)
         ON CONFLICT (mop_code) DO UPDATE SET mop_name = EXCLUDED.mop_name, mop_type = EXCLUDED.mop_type`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO accounts.mode_of_payment (business_id, mop_code, mop_name, mop_type, mop_commission_rate)
         SELECT b.id, c.mop_code, c.mop_name, c.mop_type, c.mop_commission_rate
           FROM mastercreations.business_master b CROSS JOIN main.central_data_mode_of_payment c
          WHERE c.mop_code = 8
            AND NOT EXISTS (SELECT 1 FROM accounts.mode_of_payment x
                             WHERE x.business_id = b.id AND (x.mop_code = c.mop_code OR x.mop_name = c.mop_name OR x.mop_type = 'loyalty_points'))`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_mode_of_payment' }, { mop_code: 8 });
  },
};
