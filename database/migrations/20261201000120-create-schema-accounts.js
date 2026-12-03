'use strict';

/** Schema `accounts` — financial years and periods now; chart of accounts, vouchers and GST later (client app "accounts"). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createSchema('accounts');
  },

  async down(queryInterface) {
    await queryInterface.dropSchema('accounts');
  },
};
