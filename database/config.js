'use strict';

require('dotenv').config();

const base = {
  dialect: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'zimple',
  schema: process.env.DB_SCHEMA || 'public',
  migrationStorageTableName: 'sequelize_meta',
  seederStorage: 'sequelize',
  seederStorageTableName: 'sequelize_seed_meta',
  logging: process.env.DB_LOGGING === 'true' ? console.log : false,
  dialectOptions:
    process.env.DB_SSL === 'true'
      ? { ssl: { require: true, rejectUnauthorized: false } }
      : {},
  define: { underscored: true },
};

module.exports = {
  development: base,
  test: base,
  staging: base,
  production: base,
};
