'use strict';

/**
 * main.central_data_plan — plans shown on the Subscription Plan Selection page.
 * PRICES AND LIMITS ARE PLACEHOLDERS — replace with the commercial values before go-live.
 */
const PLANS = [
  {
    plan_code: 'starter', plan_name: 'Starter', plan_description: 'Single store billing, inventory and GST accounting.',
    price_monthly: 999, price_yearly: 9990, trial_days: 14,
    max_users: 3, max_locations: 1, max_legal_entities: 1, max_storage_mb: 1024,
    features: ['pos', 'sales', 'purchase', 'inventory', 'accounts', 'gst'], sort_order: 1,
  },
  {
    plan_code: 'growth', plan_name: 'Growth', plan_description: 'Multi-location retail with CRM, loyalty and offline POS.',
    price_monthly: 2499, price_yearly: 24990, trial_days: 14,
    max_users: 15, max_locations: 5, max_legal_entities: 2, max_storage_mb: 10240,
    features: ['pos', 'sales', 'purchase', 'inventory', 'accounts', 'gst', 'multi_location', 'crm', 'loyalty', 'offline_pos'],
    sort_order: 2,
  },
  {
    plan_code: 'enterprise', plan_name: 'Enterprise', plan_description: 'Unlimited locations, franchise management, APIs and supplier portal.',
    price_monthly: 6999, price_yearly: 69990, trial_days: 30,
    max_users: null, max_locations: null, max_legal_entities: null, max_storage_mb: 102400,
    features: [
      'pos', 'sales', 'purchase', 'inventory', 'accounts', 'gst', 'multi_location', 'crm', 'loyalty',
      'offline_pos', 'franchise', 'api_access', 'supplier_portal', 'e_invoice',
    ],
    sort_order: 3,
  },
];

module.exports = {
  async up(queryInterface) {
    for (const p of PLANS) {
      await queryInterface.sequelize.query(
        `INSERT INTO main.central_data_plan
           (plan_code, plan_name, plan_description, price_monthly, price_yearly, trial_days, max_users, max_locations,
            max_legal_entities, max_storage_mb, features, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
         ON CONFLICT (plan_code) DO UPDATE SET
           plan_name = EXCLUDED.plan_name, plan_description = EXCLUDED.plan_description,
           price_monthly = EXCLUDED.price_monthly, price_yearly = EXCLUDED.price_yearly,
           trial_days = EXCLUDED.trial_days, max_users = EXCLUDED.max_users,
           max_locations = EXCLUDED.max_locations, max_legal_entities = EXCLUDED.max_legal_entities,
           max_storage_mb = EXCLUDED.max_storage_mb, features = EXCLUDED.features,
           sort_order = EXCLUDED.sort_order, updated_at = now();`,
        {
          bind: [
            p.plan_code, p.plan_name, p.plan_description, p.price_monthly, p.price_yearly, p.trial_days, p.max_users,
            p.max_locations, p.max_legal_entities, p.max_storage_mb, JSON.stringify(p.features), p.sort_order,
          ],
        },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DELETE FROM main.central_data_plan WHERE plan_code = ANY($1)
         AND id NOT IN (SELECT plan_id FROM mastercreations.business_subscription);`,
      { bind: [PLANS.map((p) => p.plan_code)] },
    );
  },
};
