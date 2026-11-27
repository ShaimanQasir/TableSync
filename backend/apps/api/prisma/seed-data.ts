/** Static demo data. Names are given as [en, ur]. Quantities are per portion. */
export type Pair = [string, string];

export const CURRENCIES = [
  { code: 'PKR', minorUnit: 2, symbol: 'Rs' },
  { code: 'USD', minorUnit: 2, symbol: '$' },
];
export const LOCALES = [
  { code: 'en', nativeName: 'English', isRtl: false },
  { code: 'ur', nativeName: 'اردو', isRtl: true },
];
export const ALLERGENS = ['PEANUT', 'TREE_NUT', 'MILK', 'EGG', 'WHEAT_GLUTEN', 'SOY', 'FISH', 'SHELLFISH', 'SESAME', 'MUSTARD', 'CELERY'];
export const DIETS = ['VEGETARIAN', 'VEGAN', 'HALAL'];
export const UNITS = [
  { code: 'g', kind: 'MASS' }, { code: 'kg', kind: 'MASS' }, { code: 'ml', kind: 'VOLUME' },
  { code: 'l', kind: 'VOLUME' }, { code: 'pc', kind: 'COUNT' }, { code: 'tsp', kind: 'VOLUME' }, { code: 'tbsp', kind: 'VOLUME' },
] as const;

export const PASSWORD = 'Passw0rd!2026';

export const STATIONS: Record<string, string> = {
  grill: 'Grill', curry: 'Curry', fry: 'Fry', drinks: 'Drinks', dessert: 'Dessert', cold: 'Cold Station',
};

export const CATEGORIES: Record<string, Pair> = {
  starters: ['Starters', 'سٹارٹرز'],
  mains: ['Mains', 'مین کورس'],
  grill: ['Grill', 'گرل'],
  drinks: ['Drinks', 'مشروبات'],
  desserts: ['Desserts', 'میٹھا'],
};

const none: string[] = [];
const MEAT = ['VEGETARIAN', 'VEGAN'];
const DAIRY = ['VEGAN'];

/** key: [en, ur, allergens, diet conflicts] */
export const INGREDIENTS: Record<string, [string, string, string[], string[]]> = {
  chicken: ['Chicken', 'مرغی', none, MEAT],
  beef: ['Beef', 'گائے کا گوشت', none, MEAT],
  lamb_mince: ['Lamb mince', 'قیمہ', none, MEAT],
  fish: ['Fish fillet', 'مچھلی', ['FISH'], MEAT],
  prawns: ['Prawns', 'جھینگے', ['SHELLFISH'], MEAT],
  pork_sausage: ['Pork sausage', 'پورک ساسیج', none, ['HALAL', 'VEGETARIAN', 'VEGAN']],
  tomato: ['Tomato', 'ٹماٹر', none, none],
  onion: ['Onion', 'پیاز', none, none],
  ginger_garlic: ['Ginger and garlic paste', 'ادرک لہسن کا پیسٹ', none, none],
  green_chili: ['Green chili', 'ہری مرچ', none, none],
  ghee: ['Ghee', 'گھی', ['MILK'], DAIRY],
  yogurt: ['Yogurt', 'دہی', ['MILK'], DAIRY],
  paneer: ['Paneer', 'پنیر', ['MILK'], DAIRY],
  egg: ['Egg', 'انڈا', ['EGG'], DAIRY],
  milk: ['Milk', 'دودھ', ['MILK'], DAIRY],
  wheat_flour: ['Wheat flour', 'آٹا', ['WHEAT_GLUTEN'], none],
  rice: ['Rice', 'چاول', none, none],
  lentils: ['Lentils', 'دال', none, none],
  peanuts: ['Peanuts', 'مونگ پھلی', ['PEANUT'], none],
  almonds: ['Almonds', 'بادام', ['TREE_NUT'], none],
  sesame: ['Sesame seeds', 'تل', ['SESAME'], none],
  sugar: ['Sugar', 'چینی', none, none],
  mint: ['Mint', 'پودینہ', none, none],
  lemon: ['Lemon', 'لیموں', none, none],
  mango: ['Mango', 'آم', none, none],
  salad_greens: ['Salad greens', 'سلاد کے پتے', none, none],
  cucumber: ['Cucumber', 'کھیرا', none, none],
  oil: ['Cooking oil', 'تیل', none, none],
  spice_mix: ['House spice mix', 'مصالحہ', none, none],
};

/** [ingredient key, quantity, unit, removable by the guest] */
export type Line = [string, number, string, boolean?];
export interface DishSeed {
  category: string; station: string; price: number; spice: number; serves: number; kcal: number; prep: number;
  name: Pair; description: Pair; lines: Line[]; steps?: [string, number | null][];
}

export const DISHES: Record<string, DishSeed> = {
  chicken_karahi: {
    category: 'mains', station: 'curry', price: 145000, spice: 3, serves: 2, kcal: 720, prep: 18,
    name: ['Chicken Karahi', 'چکن کڑاہی'], description: ['Wok-cooked chicken with tomato, ginger and green chili.', 'ٹماٹر، ادرک اور ہری مرچ کے ساتھ کڑاہی میں پکا ہوا چکن۔'],
    lines: [['chicken', 900, 'g'], ['tomato', 600, 'g'], ['ginger_garlic', 40, 'g'], ['green_chili', 6, 'pc', true], ['ghee', 60, 'ml'], ['spice_mix', 20, 'g']],
    steps: [['Heat ghee on high heat and sear the chicken for 6 minutes.', 360], ['Add ginger and garlic paste and stir for 2 minutes.', 120],
      ['Add tomato, cover and cook for 8 minutes.', 480], ['Reduce, add green chili and plate in a karahi.', null]],
  },
  seekh_kabab: {
    category: 'grill', station: 'grill', price: 89000, spice: 2, serves: 1, kcal: 480, prep: 12,
    name: ['Seekh Kabab', 'سیخ کباب'], description: ['Minced lamb skewers grilled over charcoal.', 'کوئلوں پر گرل کیے ہوئے قیمے کے سیخ۔'],
    lines: [['lamb_mince', 250, 'g'], ['onion', 50, 'g', true], ['sesame', 10, 'g', true], ['spice_mix', 10, 'g'], ['mint', 10, 'g']],
    steps: [['Mix mince with spices and rest for 10 minutes.', 600], ['Shape on skewers and grill for 8 minutes, turning often.', 480]],
  },
  beef_nihari: {
    category: 'mains', station: 'curry', price: 125000, spice: 3, serves: 2, kcal: 850, prep: 25,
    name: ['Beef Nihari', 'بیف نہاری'], description: ['Slow-cooked beef stew with rich spiced gravy.', 'آہستہ آنچ پر پکی ہوئی بیف نہاری۔'],
    lines: [['beef', 500, 'g'], ['onion', 100, 'g'], ['ginger_garlic', 30, 'g'], ['wheat_flour', 30, 'g'], ['ghee', 40, 'ml'], ['spice_mix', 25, 'g']],
  },
  daal_tadka: {
    category: 'mains', station: 'curry', price: 65000, spice: 2, serves: 1, kcal: 350, prep: 10,
    name: ['Daal Tadka', 'دال تڑکا'], description: ['Yellow lentils finished with a sizzling ghee tadka.', 'گھی کے تڑکے کے ساتھ پیلی دال۔'],
    lines: [['lentils', 200, 'g'], ['tomato', 80, 'g'], ['onion', 60, 'g'], ['ghee', 20, 'ml'], ['green_chili', 2, 'pc', true], ['spice_mix', 8, 'g']],
  },
  paneer_tikka: {
    category: 'starters', station: 'grill', price: 95000, spice: 2, serves: 2, kcal: 520, prep: 14,
    name: ['Paneer Tikka', 'پنیر تکہ'], description: ['Marinated paneer cubes grilled with peppers.', 'مصالحہ لگا پنیر، گرل کیا ہوا۔'],
    lines: [['paneer', 250, 'g'], ['yogurt', 80, 'g'], ['spice_mix', 12, 'g'], ['lemon', 1, 'pc', true]],
  },
  garlic_naan: {
    category: 'mains', station: 'grill', price: 15000, spice: 0, serves: 1, kcal: 300, prep: 6,
    name: ['Garlic Naan', 'لہسن نان'], description: ['Tandoor bread brushed with garlic and ghee.', 'لہسن اور گھی لگا تندوری نان۔'],
    lines: [['wheat_flour', 100, 'g'], ['yogurt', 20, 'g'], ['ghee', 10, 'ml'], ['ginger_garlic', 10, 'g']],
  },
  chicken_biryani: {
    category: 'mains', station: 'curry', price: 110000, spice: 4, serves: 1, kcal: 800, prep: 22,
    name: ['Chicken Biryani', 'چکن بریانی'], description: ['Fragrant basmati rice layered with spiced chicken.', 'خوشبودار چاول اور مصالحہ دار چکن۔'],
    lines: [['chicken', 250, 'g'], ['rice', 300, 'g'], ['yogurt', 40, 'g'], ['onion', 60, 'g'], ['spice_mix', 20, 'g'], ['ghee', 20, 'ml']],
    steps: [['Marinate chicken in yogurt and spices.', 600], ['Par-boil the rice with whole spices.', 420], ['Layer, seal and cook on dum for 15 minutes.', 900]],
  },
  mint_lemonade: {
    category: 'drinks', station: 'drinks', price: 30000, spice: 0, serves: 1, kcal: 120, prep: 5,
    name: ['Mint Lemonade', 'پودینہ لیمونیڈ'], description: ['Fresh lemon and mint over crushed ice.', 'تازہ لیموں اور پودینہ۔'],
    lines: [['mint', 10, 'g'], ['lemon', 2, 'pc'], ['sugar', 20, 'g']],
    steps: [['Muddle mint and lemon, add sugar and crushed ice, top with water.', null]],
  },
  mango_lassi: {
    category: 'drinks', station: 'drinks', price: 40000, spice: 0, serves: 1, kcal: 280, prep: 5,
    name: ['Mango Lassi', 'مینگو لسی'], description: ['Chilled yogurt and mango blend.', 'ٹھنڈی دہی اور آم کی لسی۔'],
    lines: [['mango', 150, 'g'], ['yogurt', 100, 'g'], ['sugar', 15, 'g'], ['milk', 100, 'ml']],
  },
  gulab_jamun: {
    category: 'desserts', station: 'dessert', price: 45000, spice: 0, serves: 1, kcal: 380, prep: 8,
    name: ['Gulab Jamun', 'گلاب جامن'], description: ['Warm milk dumplings in rose syrup.', 'گلاب کے شیرے میں گرم گلاب جامن۔'],
    lines: [['milk', 100, 'ml'], ['wheat_flour', 40, 'g'], ['sugar', 60, 'g'], ['ghee', 20, 'ml'], ['almonds', 10, 'g', true]],
  },
  kheer: {
    category: 'desserts', station: 'dessert', price: 42000, spice: 0, serves: 1, kcal: 330, prep: 8,
    name: ['Kheer', 'کھیر'], description: ['Creamy rice pudding with almonds.', 'بادام والی کریمی کھیر۔'],
    lines: [['milk', 200, 'ml'], ['rice', 40, 'g'], ['sugar', 40, 'g'], ['almonds', 10, 'g', true]],
  },
  peanut_chaat: {
    category: 'starters', station: 'fry', price: 50000, spice: 3, serves: 1, kcal: 420, prep: 7,
    name: ['Peanut Chaat', 'مونگ پھلی چاٹ'], description: ['Roasted peanuts tossed with onion, tomato and lemon.', 'بھنی ہوئی مونگ پھلی کی چاٹ۔'],
    lines: [['peanuts', 80, 'g'], ['tomato', 40, 'g'], ['onion', 40, 'g'], ['green_chili', 1, 'pc', true], ['lemon', 1, 'pc']],
  },
  fish_fry: {
    category: 'starters', station: 'fry', price: 130000, spice: 2, serves: 2, kcal: 600, prep: 15,
    name: ['Fish Fry', 'فش فرائی'], description: ['Crisp batter-fried fish with lemon.', 'کرسپی فرائی مچھلی۔'],
    lines: [['fish', 400, 'g'], ['wheat_flour', 30, 'g'], ['egg', 1, 'pc'], ['spice_mix', 10, 'g'], ['lemon', 1, 'pc', true], ['oil', 50, 'ml']],
  },
  prawn_masala: {
    category: 'mains', station: 'curry', price: 165000, spice: 4, serves: 2, kcal: 560, prep: 16,
    name: ['Prawn Masala', 'پرانز مصالحہ'], description: ['Juicy prawns in a spicy tomato masala.', 'مصالحہ دار جھینگے۔'],
    lines: [['prawns', 400, 'g'], ['tomato', 200, 'g'], ['onion', 100, 'g'], ['ginger_garlic', 20, 'g'], ['spice_mix', 20, 'g'], ['oil', 40, 'ml']],
  },
  garden_salad: {
    category: 'starters', station: 'cold', price: 38000, spice: 0, serves: 1, kcal: 140, prep: 5,
    name: ['Garden Salad', 'گارڈن سلاد'], description: ['Crisp greens, cucumber and tomato with lemon.', 'تازہ سلاد۔'],
    lines: [['salad_greens', 100, 'g'], ['cucumber', 80, 'g'], ['tomato', 60, 'g'], ['lemon', 1, 'pc', true]],
  },
  chicken_soup: {
    category: 'starters', station: 'curry', price: 55000, spice: 1, serves: 1, kcal: 260, prep: 9,
    name: ['Chicken Soup', 'چکن سوپ'], description: ['Clear chicken broth with ginger.', 'ادرک والا چکن سوپ۔'],
    lines: [['chicken', 100, 'g'], ['ginger_garlic', 10, 'g'], ['onion', 30, 'g']],
  },
  sausage_and_eggs: {
    category: 'mains', station: 'grill', price: 90000, spice: 1, serves: 1, kcal: 650, prep: 10,
    name: ['Sausage and Eggs', 'ساسیج اینڈ ایگز'], description: ['Grilled pork sausage with fried eggs.', 'گرل ساسیج اور انڈے۔'],
    lines: [['pork_sausage', 150, 'g'], ['egg', 2, 'pc'], ['oil', 15, 'ml']],
  },
};

/** How often guests order each dish in the demo history (relative weights; unlisted dishes count 1). */
export const POPULARITY: Record<string, number> = {
  chicken_karahi: 9, chicken_biryani: 10, garlic_naan: 12, seekh_kabab: 7, mint_lemonade: 8, mango_lassi: 6, daal_tadka: 5,
  beef_nihari: 5, paneer_tikka: 4, gulab_jamun: 5, kheer: 3, fish_fry: 3, prawn_masala: 2, garden_salad: 3, chicken_soup: 4,
  peanut_chaat: 2, sausage_and_eggs: 1,
};
