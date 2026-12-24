'use strict';

/**
 * Day-End Closing & Cash Denomination Submission:
 * - cash_denominations — the "Indian Currency Denomination Counter" at close: [{ kind: note|coin, value, count }].
 * - loose_cash — "CUSTOM / LOOSE CASH ENTRY": bundled cash, petty-cash vouchers, lump sums.
 *   counted_cash = Σ value × count + loose_cash.
 * - safe_drop_amount / retained_float — "Cash handed over to Main Safe. ₹5,000 retained as next day opening float."
 *   safe_drop_amount + retained_float = counted_cash; retained_float is offered as the counter's next opening float.
 */
const shift = { schema: 'salesmgmt', tableName: 'cashier_shift' };

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(shift, 'cash_denominations', {
        type: Sequelize.JSONB,
        allowNull: true,
        comment: 'Counted notes / coins at close: [{ kind: note|coin, value, count }]',
      }, { transaction });
      await queryInterface.addColumn(shift, 'loose_cash', {
        type: Sequelize.DECIMAL(18, 2),
        allowNull: false,
        defaultValue: '0',
        comment: 'Custom / loose cash entry (bundles, petty-cash vouchers, lump sums)',
      }, { transaction });
      await queryInterface.addColumn(shift, 'safe_drop_amount', {
        type: Sequelize.DECIMAL(18, 2),
        allowNull: true,
        comment: 'Cash handed over to the main safe at close',
      }, { transaction });
      await queryInterface.addColumn(shift, 'retained_float', {
        type: Sequelize.DECIMAL(18, 2),
        allowNull: true,
        comment: 'Cash left in the drawer as the next opening float',
      }, { transaction });
      await queryInterface.addConstraint(shift, {
        type: 'check',
        name: 'cashier_shift_close_cash_check',
        fields: ['loose_cash'],
        where: {
          loose_cash: { [Op.gte]: 0 },
          [Op.and]: [
            { [Op.or]: [{ safe_drop_amount: null }, { safe_drop_amount: { [Op.gte]: 0 } }] },
            { [Op.or]: [{ retained_float: null }, { retained_float: { [Op.gte]: 0 } }] },
          ],
        },
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint(shift, 'cashier_shift_close_cash_check', { transaction });
      for (const col of ['retained_float', 'safe_drop_amount', 'loose_cash', 'cash_denominations']) await queryInterface.removeColumn(shift, col, { transaction });
    });
  },
};
