export interface ILookup {
  id: string;
  name: string;
  identifier: string;
  description?: string | null;
  is_active: boolean;
  created_at?: Date;
  updated_at?: Date;
  deleted_at?: Date | null;
}

/** Fields accepted on create (id/timestamps are generated). */
export type ILookupCreation = Pick<ILookup, 'name' | 'identifier'> & Partial<Pick<ILookup, 'description' | 'is_active'>>;
