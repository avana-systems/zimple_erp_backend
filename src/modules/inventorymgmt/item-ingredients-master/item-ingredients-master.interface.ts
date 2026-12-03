/** inventorymgmt.item_ingredients_master row. */
export interface IItemIngredientsMaster {
  business_id: string;
  id: string;
  item_ingredients_master_code: number;
  ingredient_name: string;
  ingredient_description: string | null;
  ingredient_is_red_dot: boolean | null;
  ingredient_is_allergen: boolean | null;
  ingredient_health_hazard_level: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemIngredientsMasterCreation = Pick<IItemIngredientsMaster, 'business_id' | 'item_ingredients_master_code' | 'ingredient_name'> &
  Partial<Omit<IItemIngredientsMaster, 'business_id' | 'id' | 'item_ingredients_master_code' | 'ingredient_name' | 'version' | 'created_at' | 'updated_at'>>;
