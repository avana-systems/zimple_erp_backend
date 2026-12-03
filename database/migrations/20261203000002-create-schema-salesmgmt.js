'use strict';

/** Schema `salesmgmt` — POS billing, sales documents, shifts and day-end (client app "salesmgmt"). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createSchema('salesmgmt');
  },

  async down(queryInterface) {
    await queryInterface.dropSchema('salesmgmt');
  },
};
