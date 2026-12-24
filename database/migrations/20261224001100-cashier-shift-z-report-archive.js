'use strict';

/**
 * Day End Report (Z-Report): "Z-Report Archived".
 * - salesmgmt.cashier_shift.z_report_snapshot / z_report_archived_at — the Z-report as generated when the shift closed
 *   (first Z-report after close, or Submit & Close Day). The archived copy is what is shown, printed and exported from
 *   then on, so later changes (a bill of the shift cancelled afterwards) do not rewrite a closed till's Z-report;
 *   ?live=true recomputes and says whether it differs from the archive.
 * Read / written with raw SQL (not on CashierShiftModel), like the denomination columns of 20261224000800.
 */
const shift = { schema: 'salesmgmt', tableName: 'cashier_shift' };

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(shift, 'z_report_snapshot', {
        type: Sequelize.JSONB,
        allowNull: true,
        comment: 'Z-report archived at shift close (shown / printed / exported for a closed shift)',
      }, { transaction });
      await queryInterface.addColumn(shift, 'z_report_archived_at', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'When the Z-report was archived',
      }, { transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn(shift, 'z_report_archived_at', { transaction });
      await queryInterface.removeColumn(shift, 'z_report_snapshot', { transaction });
    });
  },
};
