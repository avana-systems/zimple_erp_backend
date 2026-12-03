'use strict';

/** Schema `purchasemgmt` — purchase orders, challans, invoices and returns (client app "purchasemgmt"). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createSchema('purchasemgmt');
  },

  async down(queryInterface) {
    await queryInterface.dropSchema('purchasemgmt');
  },
};
