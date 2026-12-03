'use strict';

/** Schema `customermgmt` — customers (client app "customermgmt"). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createSchema('customermgmt');
  },

  async down(queryInterface) {
    await queryInterface.dropSchema('customermgmt');
  },
};
