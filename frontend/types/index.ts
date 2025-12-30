export interface User {
  user_id: string;
  email: string;
  name: string;
  picture?: string;
  created_at: string;
}

export interface Batch {
  batch_id: string;
  pickup_date: string;
  coffee_shop: string;
  picked_up_by?: string;
  weight_lbs: number;
  grounds_quality: string;
  photos: string[];
  check_in_date?: string;
  material_added: string[];
  material_added_other?: string;
  material_added_date?: string;
  ready_for_compost_date?: string;
  packaged_date?: string;
  final_yield_lbs?: number;
  status: string;
  notes?: string;
  user_id: string;
  created_at: string;
  days_since_pickup?: number;
  days_to_package?: number;
  yield_rate?: number;
}

export interface Package {
  package_id: string;
  batch_id: string;
  package_size: string;
  package_weight_lbs: number;
  status: string;
  packaged_date: string;
  price?: number;
  user_id: string;
  created_at: string;
  coffee_shop?: string;
}

export interface Stats {
  batches_this_month: number;
  total_weight_this_month: number;
  ready_to_package: number;
  available_packages: number;
}

export interface ComparisonStats {
  coffee_shop: string;
  total_batches: number;
  average_yield_rate: number;
  average_days_to_package: number;
  quality_distribution: Record<string, number>;
}