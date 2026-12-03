'use strict';

/**
 * Schema `main` — platform-owned central data shared by every business (client app "main", CentralData* models).
 * Also enables the extensions the schema relies on: pgcrypto (gen_random_uuid) and citext (case-insensitive emails).
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS citext;');
    await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
    await queryInterface.createSchema('main');
  },

  async down(queryInterface) {
    // Extensions are left installed: other objects in the database may depend on them.
    await queryInterface.dropSchema('main');
  },
};
