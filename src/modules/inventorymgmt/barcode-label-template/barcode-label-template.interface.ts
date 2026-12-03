/** inventorymgmt.barcode_label_template — label layouts for the barcode label designer (SRD 5.13). */
export interface IBarcodeLabelTemplate {
  business_id: string;
  id: string;
  barcode_label_template_code: number;
  template_name: string;
  label_width_mm: string;
  label_height_mm: string;
  columns_per_row: number;
  gap_mm: string;
  barcode_symbology: string;
  layout: Record<string, unknown>;
  is_default: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IBarcodeLabelTemplateCreation = Partial<IBarcodeLabelTemplate> & Pick<IBarcodeLabelTemplate, 'business_id'>;
