/** main.central_data_plan row. NULL limit = unlimited. Prices are exact decimal strings. */
export interface ICentralDataPlan {
  id: string;
  plan_code: string;
  plan_name: string;
  plan_description: string | null;
  currency_code: string;
  price_monthly: string;
  price_yearly: string;
  trial_days: number;
  max_users: number | null;
  max_locations: number | null;
  max_legal_entities: number | null;
  max_storage_mb: number | null;
  features: string[];
  is_public: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}
