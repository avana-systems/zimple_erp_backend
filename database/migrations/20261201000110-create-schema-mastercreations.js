'use strict';

/** Schema `mastercreations` — owners, businesses and their masters (client app "mastercreations"). */
module.exports = {
  async up(queryInterface) {
    await queryInterface.createSchema('mastercreations');
  },

  async down(queryInterface) {
    await queryInterface.dropSchema('mastercreations');
  },
};
