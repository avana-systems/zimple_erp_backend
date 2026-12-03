'use strict';

/** Schema `inventorymgmt` — item masters, stock lots, stock ledger and stock documents (client app "inventorymgmt"). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createSchema('inventorymgmt');
  },

  async down(queryInterface) {
    await queryInterface.dropSchema('inventorymgmt');
  },
};
