/**
 * Supply Categories (Hybrid Model)
 * Each category tracks specific units needed/delivered
 */
export interface SupplyNeeds {
  food: number;       // Units: meal-equivalents
  water: number;      // Units: liters
  medical: number;    // Units: treatment-kits
  shelter: number;    // Units: people needing shelter
  rescue: number;     // Units: people needing extraction
}

/**
 * Creates an empty supply needs object
 */
export function emptySupplyNeeds(): SupplyNeeds {
  return {
    food: 0,
    water: 0,
    medical: 0,
    shelter: 0,
    rescue: 0,
  };
}

/**
 * Sum all supply values into a single number
 */
export function sumSupplies(supplies: Partial<SupplyNeeds>): number {
  return (
    (supplies.food ?? 0) +
    (supplies.water ?? 0) +
    (supplies.medical ?? 0) +
    (supplies.shelter ?? 0) +
    (supplies.rescue ?? 0)
  );
}

/**
 * Supply category keys for iteration
 */
export const SUPPLY_CATEGORIES: (keyof SupplyNeeds)[] = [
  'food',
  'water',
  'medical',
  'shelter',
  'rescue',
];

/**
 * Human-readable labels for supply categories
 */
export const SUPPLY_LABELS: Record<keyof SupplyNeeds, string> = {
  food: 'Food (meals)',
  water: 'Water (liters)',
  medical: 'Medical Kits',
  shelter: 'Shelter (people)',
  rescue: 'Rescue (people)',
};

/**
 * Icons for supply categories (emoji for MVP)
 */
export const SUPPLY_ICONS: Record<keyof SupplyNeeds, string> = {
  food: '🍚',
  water: '💧',
  medical: '🏥',
  shelter: '🏠',
  rescue: '🚁',
};

