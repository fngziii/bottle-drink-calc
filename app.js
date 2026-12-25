/**
 * ระบบคำนวณสูตรเครื่องดื่มบรรจุขวด (Bottle Brew Calculator)
 * คำนวณน้ำหนักชั่งบนตาชั่งดิจิทัล (g) แปลงเป็นปริมาตรจริง (ml) ตามความหนาแน่นของวัตถุดิบ
 * + ค่าชดเชยน้ำแบบแปรผันตามสูตร (ต่อปริมาตรชง 3,000 ml) + ระบบติดตามการชงทีละรอบ
 */

const STORAGE_KEYS = {
  RECIPES: 'bbc_recipes_v1',
  FACTORS: 'bbc_factors_v1',
  QUEUE: 'bbc_queue_v1',
  PREFS: 'bbc_prefs_v1',
  MIGRATION: 'bbc_migrated_v2'
};

const DEFAULT_POT_MAX_ML = 3000;

// ตารางค่าสัมประสิทธิ์แปลงน้ำหนักชั่งบนตาชั่ง (1 g) -> ปริมาตรจริง (ml)
const DEFAULT_YIELD_FACTORS = [
  {
    id: 'sugar',
    name: 'น้ำตาลทราย',
    factor: 0.62,
    defaultSweetener: true,
    note: 'ของแห้งละลายแทรกตัวในน้ำ เพิ่มปริมาตรจริง ~0.62 ml ต่อ 1 g'
  },
  {
    id: 'creamer',
    name: 'ครีมเทียม',
    factor: 0.78,
    defaultSweetener: false,
    note: 'ไขมันปาล์ม + กลูโคสไซรัป เมื่อละลายเพิ่มปริมาตรจริง ~0.78 ml ต่อ 1 g'
  },
  {
    id: 'powder',
    name: 'ผงโกโก้ / มัทฉะ / ผงชง',
    factor: 0.70,
    defaultSweetener: false,
    note: 'ค่าเฉลี่ยผงชงละลายน้ำ (~0.70 ml ต่อ 1 g)'
  },
  {
    id: 'salt',
    name: 'เกลือป่น / เกลือแกง',
    factor: 0.35,
    defaultSweetener: false,
    note: 'ไอออนจัดเรียงตัวแน่นในน้ำ เพิ่มปริมาตรจริง ~0.35 ml ต่อ 1 g'
  },
  {
    id: 'syrup',
    name: 'น้ำแดง / น้ำเชื่อมเข้มข้น',
    factor: 0.755,
    defaultSweetener: false,
    note: 'ความหนาแน่น ~1.325 g/ml (ชั่ง 100g ได้ปริมาตรจริง ~75.5 ml)'
  },
  {
    id: 'condensed_milk',
    name: 'นมข้นหวาน',
    factor: 0.766,
    defaultSweetener: false,
    note: 'ความหนาแน่น ~1.305 g/ml (ชั่ง 100g ได้ปริมาตรจริง ~76.6 ml)'
  },
  {
    id: 'evap_milk',
    name: 'นมข้นจืด',
    factor: 0.939,
    defaultSweetener: false,
    note: 'ความหนาแน่น ~1.065 g/ml (ชั่ง 100g ได้ปริมาตรจริง ~93.9 ml)'
  },
  {
    id: 'fresh_milk',
    name: 'นมสด (นมเมจิ) / นม Extra',
    factor: 0.957,
    defaultSweetener: false,
    note: 'ความหนาแน่น ~1.045 g/ml (ชั่ง 100g ได้ปริมาตรจริง ~95.7 ml)'
  },
  {
    id: 'lime_juice',
    name: 'น้ำมะนาว / น้ำผลไม้',
    factor: 0.970,
    defaultSweetener: false,
    note: 'ความหนาแน่น ~1.031 g/ml (ชั่ง 100g ได้ปริมาตรจริง ~97.0 ml)'
  },
  {
    id: 'liquid_base',
    name: 'น้ำชา / น้ำกาแฟสกัด / น้ำเปล่า',
    factor: 1.000,
    defaultSweetener: false,
    note: 'ความหนาแน่นใกล้เคียงน้ำบริสุทธิ์ 1.00 g/ml'
  }
];

// 7 สูตรหลักตั้งต้น (ปริมาตรมาตรฐาน 2,000 ml ต่อสูตร + ค่าชดเชยน้ำต่อการชง 3,000 ml)
const DEFAULT_RECIPES = [
  {
    id: 'coffee',
    name: 'กาแฟ',
    icon: '☕',
    color: '#6f4e37',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 500,
    waterCompPer3000Ml: 80,
    note: 'ใส่น้ำกาแฟร้อนละลายน้ำตาลและครีมเทียม ตามด้วยนมข้นหวาน นมข้นจืด และเติมน้ำร้อนปิดท้าย',
    ingredients: [
      { name: 'น้ำตาลทราย', weightG: 150, category: 'sugar', adjustBySweetness: true },
      { name: 'ครีมเทียม', weightG: 85, category: 'creamer', adjustBySweetness: false },
      { name: 'นมข้นหวาน', weightG: 200, category: 'condensed_milk', adjustBySweetness: false },
      { name: 'นมข้นจืด', weightG: 200, category: 'evap_milk', adjustBySweetness: false },
      { name: 'น้ำกาแฟสกัด', weightG: 1000, category: 'liquid_base', adjustBySweetness: false }
    ]
  },
  {
    id: 'thai_tea',
    name: 'ชาเย็น',
    icon: '🧋',
    color: '#ea580c',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 500,
    waterCompPer3000Ml: 80,
    note: 'ใช้น้ำชาแดงร้อนละลายของแห้ง เติมนมข้นหวาน นมข้นจืด และเติมน้ำร้อนให้ได้ปริมาตรตามเป้า',
    ingredients: [
      { name: 'น้ำตาลทราย', weightG: 150, category: 'sugar', adjustBySweetness: true },
      { name: 'ครีมเทียม', weightG: 85, category: 'creamer', adjustBySweetness: false },
      { name: 'นมข้นหวาน', weightG: 200, category: 'condensed_milk', adjustBySweetness: false },
      { name: 'นมข้นจืด', weightG: 200, category: 'evap_milk', adjustBySweetness: false },
      { name: 'น้ำชาแดง (ชาไทย)', weightG: 1000, category: 'liquid_base', adjustBySweetness: false }
    ]
  },
  {
    id: 'green_tea',
    name: 'ชาเขียว',
    icon: '🍵',
    color: '#16a34a',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 500,
    waterCompPer3000Ml: 80,
    note: 'ใช้น้ำชาเขียวสกัดร้อนละลายของแห้ง เติมนมข้นหวาน นมข้นจืด และเติมน้ำร้อนปิดท้าย',
    ingredients: [
      { name: 'น้ำตาลทราย', weightG: 150, category: 'sugar', adjustBySweetness: true },
      { name: 'ครีมเทียม', weightG: 85, category: 'creamer', adjustBySweetness: false },
      { name: 'นมข้นหวาน', weightG: 200, category: 'condensed_milk', adjustBySweetness: false },
      { name: 'นมข้นจืด', weightG: 200, category: 'evap_milk', adjustBySweetness: false },
      { name: 'น้ำชาเขียวสกัด', weightG: 1000, category: 'liquid_base', adjustBySweetness: false }
    ]
  },
  {
    id: 'oliang',
    name: 'โอเลี้ยง',
    icon: '🖤',
    color: '#1e293b',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 645,
    waterCompPer3000Ml: 60,
    note: 'ละลายน้ำตาลทรายในน้ำกาแฟและน้ำร้อน คนให้ละลายใสก่อนบรรจุขวด',
    ingredients: [
      { name: 'น้ำกาแฟ (โอเลี้ยง)', weightG: 1200, category: 'liquid_base', adjustBySweetness: false },
      { name: 'น้ำตาลทราย', weightG: 250, category: 'sugar', adjustBySweetness: true }
    ]
  },
  {
    id: 'lemon_tea',
    name: 'ชามะนาว',
    icon: '🍋',
    color: '#ca8a04',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 676,
    waterCompPer3000Ml: 60,
    note: 'ละลายน้ำตาลและเกลือกับชาแดงและน้ำร้อนให้เข้ากัน แนะนำใส่น้ำมะนาวท้ายสุดเพื่อคงความหอมสดชื่น',
    ingredients: [
      { name: 'น้ำตาลทราย', weightG: 330, category: 'sugar', adjustBySweetness: true },
      { name: 'น้ำมะนาว', weightG: 120, category: 'lime_juice', adjustBySweetness: false },
      { name: 'เกลือ', weightG: 9, category: 'salt', adjustBySweetness: false },
      { name: 'ชาแดง', weightG: 1000, category: 'liquid_base', adjustBySweetness: false }
    ]
  },
  {
    id: 'cocoa',
    name: 'โกโก้',
    icon: '🍫',
    color: '#7c2d12',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 1362,
    waterCompPer3000Ml: 60,
    note: 'ใช้ผงโกโก้ทิวลิปผสมผงโกโก้แวน ตีละลายกับน้ำร้อนจัดก่อนเติมนมเพื่อไม่ให้ผงโกโก้จับตัวเป็นก้อน',
    ingredients: [
      { name: 'ผงโกโก้ทิวลิป', weightG: 50, category: 'powder', adjustBySweetness: false },
      { name: 'ผงโกโก้แวน', weightG: 25, category: 'powder', adjustBySweetness: false },
      { name: 'ครีมเทียม', weightG: 85, category: 'creamer', adjustBySweetness: false },
      { name: 'น้ำตาลทราย', weightG: 150, category: 'sugar', adjustBySweetness: true },
      { name: 'นมข้นหวาน', weightG: 250, category: 'condensed_milk', adjustBySweetness: false },
      { name: 'นมข้นจืด', weightG: 250, category: 'evap_milk', adjustBySweetness: false }
    ]
  },
  {
    id: 'pink_milk',
    name: 'นมชมพู',
    icon: '🌸',
    color: '#db2777',
    baseVolumeMl: 2000,
    waterMode: 'auto',
    manualWaterG: 1353,
    waterCompPer3000Ml: 60,
    note: 'ละลายน้ำตาลและครีมเทียมในน้ำร้อนก่อน แล้วจึงเติมน้ำแดง นมเมจิ และนมข้นจืด',
    ingredients: [
      { name: 'น้ำแดง', weightG: 225, category: 'syrup', adjustBySweetness: false },
      { name: 'น้ำตาลทราย', weightG: 125, category: 'sugar', adjustBySweetness: true },
      { name: 'นมเมจิ', weightG: 250, category: 'fresh_milk', adjustBySweetness: false },
      { name: 'ครีมเทียม', weightG: 85, category: 'creamer', adjustBySweetness: false },
      { name: 'นมข้นจืด', weightG: 100, category: 'evap_milk', adjustBySweetness: false }
    ]
  }
];

// ==================== STATE ====================
const state = {
  recipes: [],
  factors: [],
  queue: [],
  activeQueueUid: null,
  selectedRecipeId: 'coffee',
  inputMode: 'bottles', // 'bottles' | 'volume'
  qty200: 0,
  qty120: 0,
  directVolumeMl: 0,
  sweetnessPct: 100,
  vesselMode: 'pot', // 'pot' | 'pitcher'
  potMaxMl: DEFAULT_POT_MAX_ML,
  potSplitStyle: 'equal', // 'equal' | 'full_remainder' | 'single'
  roundingMode: 'smart', // 'smart' | 'dec1' | 'int'
  weighMode: 'separate', // 'separate' | 'cumulative'
  queueTotalsFilter: 'remaining', // 'remaining' | 'all'
  batchProgress: {}, // { [groupId]: completedRoundCount }
  wakeLockEnabled: false,
  wakeLockSentinel: null,
  checkedKeys: new Set()
};

// ==================== STORAGE & MIGRATION ====================
function cloneDeep(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getDefaultWaterCompForRecipe(recipeId) {
  const def = DEFAULT_RECIPES.find((r) => r.id === recipeId);
  return def ? def.waterCompPer3000Ml : 60;
}

function loadState() {
  try {
    const savedFactors = localStorage.getItem(STORAGE_KEYS.FACTORS);
    if (savedFactors) {
      const parsed = JSON.parse(savedFactors);
      state.factors = DEFAULT_YIELD_FACTORS.map((def) => {
        const found = parsed.find((p) => p.id === def.id);
        return found ? { ...def, factor: Number(found.factor) } : cloneDeep(def);
      });
    } else {
      state.factors = cloneDeep(DEFAULT_YIELD_FACTORS);
    }

    const savedRecipes = localStorage.getItem(STORAGE_KEYS.RECIPES);
    let recipesMigrated = false;
    if (savedRecipes) {
      const parsed = JSON.parse(savedRecipes);
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.recipes = parsed.map((r) => {
          if (r.waterCompPer3000Ml === undefined || r.waterCompPer3000Ml === null) {
            recipesMigrated = true;
            return { ...r, waterCompPer3000Ml: getDefaultWaterCompForRecipe(r.id) };
          }
          return r;
        });
      } else {
        state.recipes = cloneDeep(DEFAULT_RECIPES);
      }
    } else {
      state.recipes = cloneDeep(DEFAULT_RECIPES);
    }

    const savedQueue = localStorage.getItem(STORAGE_KEYS.QUEUE);
    if (savedQueue) {
      state.queue = JSON.parse(savedQueue) || [];
    }

    const hasMigratedV2 = localStorage.getItem(STORAGE_KEYS.MIGRATION) === '1';
    const savedPrefs = localStorage.getItem(STORAGE_KEYS.PREFS);
    let prefsMigrated = false;

    if (savedPrefs) {
      const prefs = JSON.parse(savedPrefs);
      if (prefs.potMaxMl) {
        // อัปเกรดอัตโนมัติจากค่ามาตรฐานเก่า 5,500 ml -> 3,000 ml ครั้งแรกหลังอัปเดต v2
        if (!hasMigratedV2 && Number(prefs.potMaxMl) === 5500) {
          state.potMaxMl = DEFAULT_POT_MAX_ML;
          prefsMigrated = true;
        } else {
          state.potMaxMl = Math.max(500, Number(prefs.potMaxMl));
        }
      }
      if (prefs.potSplitStyle) state.potSplitStyle = prefs.potSplitStyle;
      if (prefs.roundingMode) state.roundingMode = prefs.roundingMode;
      if (prefs.vesselMode) state.vesselMode = prefs.vesselMode;
      if (prefs.weighMode) state.weighMode = prefs.weighMode;
    }

    if (!hasMigratedV2) {
      localStorage.setItem(STORAGE_KEYS.MIGRATION, '1');
      prefsMigrated = true;
    }

    if (recipesMigrated) saveRecipes();
    if (prefsMigrated) savePrefs();

    if (!state.recipes.some((r) => r.id === state.selectedRecipeId)) {
      state.selectedRecipeId = state.recipes[0].id;
    }
  } catch (err) {
    console.error('Failed loading state:', err);
    state.factors = cloneDeep(DEFAULT_YIELD_FACTORS);
    state.recipes = cloneDeep(DEFAULT_RECIPES);
    state.potMaxMl = DEFAULT_POT_MAX_ML;
  }
}

function saveRecipes() {
  localStorage.setItem(STORAGE_KEYS.RECIPES, JSON.stringify(state.recipes));
}

function saveFactors() {
  localStorage.setItem(STORAGE_KEYS.FACTORS, JSON.stringify(state.factors));
}

function saveQueue() {
  localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(state.queue));
}

function savePrefs() {
  localStorage.setItem(
    STORAGE_KEYS.PREFS,
    JSON.stringify({
      potMaxMl: state.potMaxMl,
      potSplitStyle: state.potSplitStyle,
      roundingMode: state.roundingMode,
      vesselMode: state.vesselMode,
      weighMode: state.weighMode
    })
  );
}

// ==================== CORE PHYSICS & MATH ENGINE ====================
function getFactorForCategory(categoryId) {
  const found = state.factors.find((f) => f.id === categoryId);
  return found ? Number(found.factor) : 1.0;
}

/**
 * คำนวณสูตรสำหรับปริมาตรเป้าหมาย 1 หม้อ/เหยือก (targetMl)
 * - ลดเฉพาะวัตถุดิบที่ adjustBySweetness === true (น้ำตาลทราย) ตาม sweetnessPct
 * - คำนวณน้ำร้อนสุทธิ + บวกค่าชดเชยน้ำประจำสูตร (waterCompPer3000Ml ปรับสัดส่วนตาม targetMl / 3000)
 */
function calculateSingleBatch(recipe, targetMl, sweetnessPct) {
  const baseVol = Number(recipe.baseVolumeMl) || 2000;
  const scale = targetMl / baseVol;
  const sweetRatio = Math.max(0, Number(sweetnessPct) / 100);

  let totalIngredientsRealVolMl = 0;
  let totalSweetnessCompensatedMl = 0;

  const items = recipe.ingredients.map((ing) => {
    const factor = getFactorForCategory(ing.category);
    const weight100 = Number(ing.weightG) * scale;
    const finalWeightG = ing.adjustBySweetness ? weight100 * sweetRatio : weight100;
    const realVolumeMl = finalWeightG * factor;

    totalIngredientsRealVolMl += realVolumeMl;

    if (ing.adjustBySweetness && sweetRatio !== 1) {
      const normalVolMl = weight100 * factor;
      totalSweetnessCompensatedMl += normalVolMl - realVolumeMl;
    }

    return {
      name: ing.name,
      category: ing.category,
      factor,
      adjustBySweetness: Boolean(ing.adjustBySweetness),
      baseScaledWeightG: weight100,
      weightG: finalWeightG,
      realVolumeMl
    };
  });

  // คำนวณน้ำร้อนสุทธิ (ก่อนบวกค่าชดเชยน้ำประจำสูตร)
  let netHotWaterMl = 0;
  if (recipe.waterMode === 'manual') {
    const manualScaled = (Number(recipe.manualWaterG) || 0) * scale;
    netHotWaterMl = Math.max(0, manualScaled + totalSweetnessCompensatedMl);
  } else {
    netHotWaterMl = Math.max(0, targetMl - totalIngredientsRealVolMl);
  }

  // ค่าชดเชยน้ำประจำสูตรแบบแปรผันตามปริมาณน้ำที่ชง (อ้างอิงต่อ 3,000 ml)
  const compPer3000 = Math.max(0, Number(recipe.waterCompPer3000Ml ?? getDefaultWaterCompForRecipe(recipe.id)) || 0);
  const waterCompMl = targetMl > 0 ? (targetMl / 3000) * compPer3000 : 0;
  const hotWaterWeighG = Math.max(0, netHotWaterMl + waterCompMl);

  return {
    targetMl,
    scale,
    sweetnessPct,
    items,
    totalIngredientsRealVolMl,
    totalSweetnessCompensatedMl,
    netHotWaterMl,
    compPer3000,
    waterCompMl,
    hotWaterWeighG
  };
}

/**
 * แบ่งรอบการชงตามภาชนะที่เลือก (หม้อ/ถัง 3,000 ml vs เหยือกตวง 2,000 ml)
 * กรณีรอบไม่เท่ากัน (เช่น หม้อเต็ม + หม้อเศษ หรือ เหยือกเต็ม + เหยือกเศษ) จะคืน 2 การ์ดแสดงพร้อมกันได้
 */
function buildVesselBatches(recipe, totalVolumeMl, sweetnessPct, vesselOpts = null) {
  if (totalVolumeMl <= 0) return [];

  const vesselMode = vesselOpts?.vesselMode || state.vesselMode;
  const potMaxMl = Math.max(500, Number(vesselOpts?.potMaxMl || state.potMaxMl) || DEFAULT_POT_MAX_ML);
  const potSplitStyle = vesselOpts?.potSplitStyle || state.potSplitStyle;

  if (vesselMode === 'pitcher') {
    const PITCHER_MAX = 2000;
    const fullCount = Math.floor(totalVolumeMl / PITCHER_MAX);
    const remainderMl = Math.round((totalVolumeMl - fullCount * PITCHER_MAX) * 100) / 100;
    const groups = [];

    if (fullCount > 0) {
      groups.push({
        id: 'pitcher_full',
        shortLabel: 'เหยือกเต็ม 2,000 ml',
        title: fullCount > 1 ? `เหยือกตวงเต็ม 2,000 ml (${fullCount} รอบเท่ากัน)` : 'เหยือกตวงเต็ม 2,000 ml (1 รอบ)',
        repeatCount: fullCount,
        volumeMl: PITCHER_MAX,
        showPitcherMark: true,
        calc: calculateSingleBatch(recipe, PITCHER_MAX, sweetnessPct)
      });
    }

    if (remainderMl > 0.5) {
      groups.push({
        id: 'pitcher_rem',
        shortLabel: `เหยือกเศษ ${formatInt(remainderMl)} ml`,
        title: fullCount > 0 ? `เหยือกตวงรอบเศษ (${formatInt(remainderMl)} ml • 1 รอบ)` : `ชงใส่เหยือกตวง (${formatInt(remainderMl)} ml • 1 รอบ)`,
        repeatCount: 1,
        volumeMl: remainderMl,
        showPitcherMark: true,
        calc: calculateSingleBatch(recipe, remainderMl, sweetnessPct)
      });
    }

    return groups;
  }

  // โหมดถัง / หม้อ (pot)
  if (totalVolumeMl <= potMaxMl || potSplitStyle === 'single') {
    return [
      {
        id: 'pot_single',
        shortLabel: `หม้อ ${formatInt(totalVolumeMl)} ml`,
        title: totalVolumeMl > potMaxMl ? 'ชงรวมรวดเดียว (เกินความจุหม้อที่ตั้งไว้)' : 'ชงรวดเดียว 1 หม้อ',
        repeatCount: 1,
        volumeMl: totalVolumeMl,
        showPitcherMark: false,
        calc: calculateSingleBatch(recipe, totalVolumeMl, sweetnessPct)
      }
    ];
  }

  if (potSplitStyle === 'equal') {
    const numPots = Math.ceil(totalVolumeMl / potMaxMl);
    const eachPotMl = totalVolumeMl / numPots;
    return [
      {
        id: 'pot_equal',
        shortLabel: `หม้อละ ${formatSmartNum(eachPotMl)} ml`,
        title: `แบ่งชงเท่ากัน ${numPots} รอบ (รอบละ ${formatSmartNum(eachPotMl)} ml)`,
        repeatCount: numPots,
        volumeMl: eachPotMl,
        showPitcherMark: false,
        calc: calculateSingleBatch(recipe, eachPotMl, sweetnessPct)
      }
    ];
  }

  // full_remainder สำหรับหม้อใหญ่ -> แสดง 2 การ์ดพร้อมกันเมื่อมีเศษ
  const fullPots = Math.floor(totalVolumeMl / potMaxMl);
  const remPotMl = Math.round((totalVolumeMl - fullPots * potMaxMl) * 100) / 100;
  const groups = [];
  if (fullPots > 0) {
    groups.push({
      id: 'pot_full',
      shortLabel: `หม้อเต็ม ${formatInt(potMaxMl)} ml`,
      title: `หม้อเต็ม ${formatInt(potMaxMl)} ml (${fullPots} รอบ)`,
      repeatCount: fullPots,
      volumeMl: potMaxMl,
      showPitcherMark: false,
      calc: calculateSingleBatch(recipe, potMaxMl, sweetnessPct)
    });
  }
  if (remPotMl > 0.5) {
    groups.push({
      id: 'pot_rem',
      shortLabel: `หม้อเศษ ${formatInt(remPotMl)} ml`,
      title: `หม้อเศษ ${formatInt(remPotMl)} ml (1 รอบ)`,
      repeatCount: 1,
      volumeMl: remPotMl,
      showPitcherMark: false,
      calc: calculateSingleBatch(recipe, remPotMl, sweetnessPct)
    });
  }
  return groups;
}

function getTotalRounds(groups) {
  return groups.reduce((sum, g) => sum + g.repeatCount, 0);
}

function getDoneRounds(groups, progressMap) {
  return groups.reduce((sum, g) => {
    const done = Math.max(0, Math.min(g.repeatCount, Number(progressMap?.[g.id] || 0)));
    return sum + done;
  }, 0);
}

// ==================== FORMATTING HELPERS ====================
function formatWeight(val) {
  const num = Number(val) || 0;
  if (state.roundingMode === 'int') {
    return Math.round(num).toLocaleString('th-TH');
  }
  if (state.roundingMode === 'dec1') {
    const r = Math.round(num * 10) / 10;
    return r.toLocaleString('th-TH', {
      minimumFractionDigits: r % 1 === 0 ? 0 : 1,
      maximumFractionDigits: 1
    });
  }
  // 'smart': น้อยกว่า 25g (เช่น เกลือ 6.8g) แสดงทศนิยม 1 ตำแหน่ง นอกนั้นปัดจำนวนเต็มกรัมให้อ่านไว
  if (num > 0 && num < 25) {
    const r = Math.round(num * 10) / 10;
    return r.toLocaleString('th-TH', { maximumFractionDigits: 1 });
  }
  return Math.round(num).toLocaleString('th-TH');
}

function formatInt(val) {
  return Math.round(Number(val) || 0).toLocaleString('th-TH');
}

function formatSmartNum(val) {
  const r = Math.round((Number(val) || 0) * 10) / 10;
  return r.toLocaleString('th-TH', { maximumFractionDigits: 1 });
}

function getCurrentTotalVolumeMl() {
  if (state.inputMode === 'volume') {
    return Math.max(0, Number(state.directVolumeMl) || 0);
  }
  const q200 = Math.max(0, Math.floor(Number(state.qty200) || 0));
  const q120 = Math.max(0, Math.floor(Number(state.qty120) || 0));
  return q200 * 200 + q120 * 120;
}

function getSelectedRecipe() {
  return state.recipes.find((r) => r.id === state.selectedRecipeId) || state.recipes[0];
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 2800);
}

function resetCalculatorInputsToZero() {
  state.qty200 = 0;
  state.qty120 = 0;
  state.directVolumeMl = 0;
  state.activeQueueUid = null;
  state.batchProgress = {};
  state.checkedKeys.clear();

  const q200El = document.getElementById('qty200');
  const q120El = document.getElementById('qty120');
  const volEl = document.getElementById('directVolumeMl');
  if (q200El) q200El.value = 0;
  if (q120El) q120El.value = 0;
  if (volEl) volEl.value = 0;
}

function onManualOrderEdited() {
  state.activeQueueUid = null;
  state.batchProgress = {};
  state.checkedKeys.clear();
}

const ICED_CUP_STYLES = {
  coffee: { liquid: '#6f4e37', topMilk: '#d6b89c', straw: '#92400e', hasMilk: true },
  thai_tea: { liquid: '#ea580c', topMilk: '#fed7aa', straw: '#c2410c', hasMilk: true },
  green_tea: { liquid: '#16a34a', topMilk: '#bbf7d0', straw: '#15803d', hasMilk: true },
  oliang: { liquid: '#1e293b', topMilk: '#334155', straw: '#0f172a', hasMilk: false },
  pink_milk: { liquid: '#ec4899', topMilk: '#fbcfe8', straw: '#be185d', hasMilk: true }
};

const DEFAULT_EMOJI_SET = new Set(['☕', '🧋', '🍵', '🖤', '🌸', '🧡']);

function renderDrinkIconHtml(recipeId, fallbackIcon) {
  const style = ICED_CUP_STYLES[recipeId];
  if (style && (!fallbackIcon || DEFAULT_EMOJI_SET.has(fallbackIcon))) {
    const milkLayer = style.hasMilk
      ? `<path d="M6.5 11.5h11l-.5 3.2c-2.5 1.2-7.5 1.2-10 0l-.5-3.2z" fill="${style.topMilk}" opacity="0.88"/>`
      : '';
    return `
      <svg class="drink-svg-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M13.5 2L11.8 8.5" stroke="${style.straw}" stroke-width="2" stroke-linecap="round"/>
        <path d="M5.5 8.5h13l-1.3 12a1.5 1.5 0 0 1-1.5 1.3H8.3a1.5 1.5 0 0 1-1.5-1.3l-1.3-12z" fill="${style.liquid}" stroke="#475569" stroke-width="1.2"/>
        ${milkLayer}
        <rect x="8.2" y="10" width="3.2" height="3.2" rx="0.6" transform="rotate(12 8.2 10)" fill="#ffffff" fill-opacity="0.72"/>
        <rect x="12.5" y="10.4" width="3" height="3" rx="0.6" transform="rotate(-10 12.5 10.4)" fill="#ffffff" fill-opacity="0.68"/>
        <path d="M5 8.5a7 3.2 0 0 1 14 0" fill="#e2e8f0" fill-opacity="0.7" stroke="#475569" stroke-width="1.2"/>
      </svg>
    `;
  }
  return escapeHtml(fallbackIcon || '🧋');
}

// ==================== QUEUE PROGRESS SYNC ====================
function findMatchingQueueItem(recipe, totalVol) {
  if (state.activeQueueUid) {
    return state.queue.find((q) => q.uid === state.activeQueueUid) || null;
  }
  if (!recipe || totalVol <= 0) return null;
  return (
    state.queue.find(
      (q) =>
        q.status !== 'done' &&
        q.recipeId === recipe.id &&
        q.totalVolumeMl === totalVol &&
        (q.sweetnessPct ?? 100) === state.sweetnessPct
    ) ||
    state.queue.find(
      (q) => q.status !== 'done' && q.recipeId === recipe.id && q.totalVolumeMl === totalVol
    ) ||
    null
  );
}

function syncBatchProgressToQueue(groups) {
  const recipe = getSelectedRecipe();
  const totalVol = getCurrentTotalVolumeMl();
  const target = findMatchingQueueItem(recipe, totalVol);
  const totalAll = getTotalRounds(groups);
  const doneAll = getDoneRounds(groups, state.batchProgress);

  if (target) {
    target.batchProgress = cloneDeep(state.batchProgress);
    target.doneRounds = doneAll;
    target.totalRounds = totalAll;
    target.vesselMode = state.vesselMode;
    target.potMaxMl = state.potMaxMl;
    target.potSplitStyle = state.potSplitStyle;
    if (doneAll >= totalAll && totalAll > 0) {
      target.status = 'done';
    } else if (doneAll > 0) {
      target.status = 'partial';
    } else {
      target.status = 'pending';
    }
    saveQueue();
  }
  return { target, doneAll, totalAll };
}

function clearChecklistForGroup(groupId) {
  Array.from(state.checkedKeys).forEach((k) => {
    if (k.startsWith(`${groupId}_`)) {
      state.checkedKeys.delete(k);
    }
  });
}

function completeRoundForGroup(groupId, groups) {
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;

  const currentDone = Number(state.batchProgress[groupId] || 0);
  if (currentDone < group.repeatCount) {
    state.batchProgress[groupId] = currentDone + 1;
  }
  clearChecklistForGroup(groupId);

  const recipe = getSelectedRecipe();
  const { target, doneAll, totalAll } = syncBatchProgressToQueue(groups);

  if (doneAll >= totalAll && totalAll > 0) {
    const labelName = target ? target.recipeName : recipe ? recipe.name : '';
    resetCalculatorInputsToZero();
    renderQueue();
    renderCalculator();
    switchTab('queue');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`ชง "${labelName}" ครบทั้ง ${totalAll} รอบเสร็จแล้ว! 🎉`);
  } else {
    renderQueue();
    renderCalculator();
    showToast(`ชงเสร็จแล้ว ${doneAll}/${totalAll} รอบ! ล้างติ๊กถูกให้พร้อมชงรอบถัดไปแล้ว`);
  }
}

function toggleRoundPill(groupId, roundIndex, groups) {
  const group = groups.find((g) => g.id === groupId);
  if (!group) return;

  const currentDone = Number(state.batchProgress[groupId] || 0);
  if (roundIndex <= currentDone) {
    // แตะรอบที่เสร็จแล้วเพื่อย้อนกลับ
    state.batchProgress[groupId] = roundIndex - 1;
    syncBatchProgressToQueue(groups);
    renderQueue();
    renderCalculator();
    showToast(`ย้อนกลับไปสถานะชงรอบที่ ${roundIndex}`);
  } else if (roundIndex === currentDone + 1) {
    completeRoundForGroup(groupId, groups);
  }
}

// ==================== UI RENDERERS ====================
function renderRecipeSelector() {
  const grid = document.getElementById('recipeGrid');
  grid.innerHTML = '';

  state.recipes.forEach((recipe) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `recipe-pill ${recipe.id === state.selectedRecipeId ? 'active' : ''}`;
    btn.style.setProperty('--pill-color', recipe.color || '#0f766e');
    btn.innerHTML = `
      <span class="rp-icon">${renderDrinkIconHtml(recipe.id, recipe.icon)}</span>
      <div>
        <div class="rp-name">${escapeHtml(recipe.name)}</div>
        <div class="rp-sub">สูตร ${formatInt(recipe.baseVolumeMl)} ml</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      state.selectedRecipeId = recipe.id;
      onManualOrderEdited();
      renderRecipeSelector();
      renderCalculator();
    });
    grid.appendChild(btn);
  });
}

function renderCalculator() {
  const recipe = getSelectedRecipe();
  if (!recipe) return;

  const totalVol = getCurrentTotalVolumeMl();
  const q200 = Math.max(0, Math.floor(Number(state.qty200) || 0));
  const q120 = Math.max(0, Math.floor(Number(state.qty120) || 0));

  // Subtexts for bottles
  document.getElementById('sub200Text').textContent = `= ${formatInt(q200 * 200)} ml`;
  document.getElementById('sub120Text').textContent = `= ${formatInt(q120 * 120)} ml`;

  // Total Volume Banner
  document.getElementById('totalVolumeNumber').textContent = formatInt(totalVol);
  const liters = (totalVol / 1000).toFixed(2);
  const ratio = (totalVol / (recipe.baseVolumeMl || 2000)).toFixed(2);
  document.getElementById('totalVolumeLiters').textContent = `(${liters} ลิตร • ${ratio} เท่าของสูตรหลัก)`;

  let hintText = '';
  if (state.inputMode === 'bottles') {
    const parts = [];
    if (q200 > 0) parts.push(`ขวด 200ml × ${q200} ใบ`);
    if (q120 > 0) parts.push(`ขวด 120ml × ${q120} ใบ`);
    hintText = parts.length > 0 ? parts.join(' + ') : 'กรุณาระบุจำนวนขวดอย่างน้อย 1 ใบ';
  } else {
    const eq200 = Math.floor(totalVol / 200);
    const eq120 = Math.floor(totalVol / 120);
    hintText =
      totalVol > 0
        ? `กรอกขวด 200ml ได้ ~${eq200} ขวด หรือ ขวด 120ml ได้ ~${eq120} ขวด`
        : 'กรุณาระบุปริมาตรที่ต้องการชง';
  }
  document.getElementById('totalVolumeBottleHint').textContent = hintText;

  // Pot sub-options visibility & advanced summary
  const potOptionsBar = document.getElementById('potOptionsBar');
  const pitcherNote = document.getElementById('pitcherModeSettingNote');
  if (state.vesselMode === 'pot') {
    potOptionsBar.classList.remove('hidden');
    if (pitcherNote) pitcherNote.classList.add('hidden');
  } else {
    potOptionsBar.classList.add('hidden');
    if (pitcherNote) pitcherNote.classList.remove('hidden');
  }

  // Update Vessel card title to reflect current potMaxMl
  const potCardTitle = document.querySelector('.vessel-card[data-vessel="pot"] .vc-title');
  if (potCardTitle) {
    potCardTitle.textContent = `🍲 ชงใส่ถัง / หม้อ (${formatInt(state.potMaxMl)} ml)`;
  }

  const advSummaryEl = document.getElementById('advancedSummaryText');
  if (advSummaryEl) {
    if (state.vesselMode === 'pot') {
      const splitLabel =
        state.potSplitStyle === 'equal'
          ? 'หารเท่ากัน'
          : state.potSplitStyle === 'full_remainder'
          ? 'หม้อเต็ม+เศษ'
          : 'รวมก้อนเดียว';
      advSummaryEl.textContent = `หม้อ ${formatInt(state.potMaxMl)} ml • ${splitLabel}`;
    } else {
      advSummaryEl.textContent = 'เหยือก 2,000 ml • แยกเต็ม+เศษ';
    }
  }

  // Sweetness info note
  const sweetNote = document.getElementById('sweetnessNote');
  if (state.sweetnessPct !== 100 && totalVol > 0) {
    const fullBatchSample = calculateSingleBatch(recipe, totalVol, state.sweetnessPct);
    const compMl = fullBatchSample.totalSweetnessCompensatedMl;
    sweetNote.classList.remove('hidden');
    if (compMl >= 0) {
      sweetNote.innerHTML = `💡 <strong>หวาน ${state.sweetnessPct}%:</strong> ลดเฉพาะ<strong>น้ำตาลทราย</strong>ลงเหลือ ${state.sweetnessPct}% (นมข้นหวานคงเดิม) และบวกน้ำร้อนชดเชยปริมาตรที่หายไป <strong>+${formatSmartNum(compMl)} g (ml)</strong> อัตโนมัติ`;
    } else {
      sweetNote.innerHTML = `💡 <strong>หวานเพิ่ม ${state.sweetnessPct}%:</strong> เพิ่มน้ำตาลทรายตามสัดส่วน และหักน้ำร้อนออก <strong>${formatSmartNum(compMl)} g (ml)</strong> เพื่อไม่ให้ล้นขีด`;
    }
  } else {
    sweetNote.classList.add('hidden');
  }

  // Right Panel Header
  const titleEl = document.getElementById('resultMenuTitle');
  titleEl.innerHTML = `<span>${renderDrinkIconHtml(recipe.id, recipe.icon)}</span> <span>สูตรชง: ${escapeHtml(recipe.name)}</span>`;
  titleEl.style.color = recipe.color || '#0f172a';

  // Render Batches
  const outputArea = document.getElementById('batchesOutputArea');
  outputArea.innerHTML = '';

  const finishBtn = document.getElementById('btnFinishBrew');

  if (totalVol <= 0) {
    state.activeQueueUid = null;
    state.batchProgress = {};
    outputArea.innerHTML = `
      <div class="zero-volume-state">
        <p style="font-size:1.8rem;margin-bottom:6px;">⚖️</p>
        <p>กรอกจำนวนขวดด้านซ้ายเพื่อแสดงน้ำหนักวัตถุดิบที่ต้องชั่ง</p>
      </div>
    `;
    finishBtn.textContent = '✅ ชงเสร็จแล้ว (ไปดูคิวชงน้ำ)';
    return;
  }

  const groups = buildVesselBatches(recipe, totalVol, state.sweetnessPct);
  const totalRoundsAll = getTotalRounds(groups);
  const doneRoundsAll = getDoneRounds(groups, state.batchProgress);
  const remainingRoundsAll = Math.max(0, totalRoundsAll - doneRoundsAll);

  if (state.activeQueueUid) {
    const progressSuffix = totalRoundsAll > 1 ? ` • ชงแล้ว ${doneRoundsAll}/${totalRoundsAll} รอบ` : '';
    const qBanner = document.createElement('div');
    qBanner.className = 'active-queue-banner';
    qBanner.innerHTML = `
      <span>📋 กำลังชงตามคิว: <strong>${escapeHtml(recipe.name)} (${formatInt(totalVol)} ml${progressSuffix})</strong></span>
      <button type="button" class="btn-ghost btn-sm" id="btnUnlinkQueue" style="padding:2px 8px;font-size:0.76rem;">ยกเลิกผูกคิว</button>
    `;
    outputArea.appendChild(qBanner);
    qBanner.querySelector('#btnUnlinkQueue').addEventListener('click', () => {
      state.activeQueueUid = null;
      renderCalculator();
    });
  }

  if (recipe.note) {
    const noteDiv = document.createElement('div');
    noteDiv.className = 'recipe-note-box';
    noteDiv.textContent = `📌 ${recipe.note}`;
    outputArea.appendChild(noteDiv);
  }

  const isCumulative = state.weighMode === 'cumulative';
  if (isCumulative) {
    const cumBanner = document.createElement('div');
    cumBanner.className = 'cumulative-banner';
    cumBanner.innerHTML =
      '📈 <strong>โหมดชั่งสะสมต่อเนื่อง:</strong> วางหม้อกด Tare เป็น 0 ครั้งเดียว แล้วเติมวัตถุดิบตามตัวเลขบนตาชั่งต่อเนื่องได้เลย';
    outputArea.appendChild(cumBanner);
  }

  // อัปเดตข้อความปุ่มหลักด้านล่างตามจำนวนรอบที่เหลือ
  if (totalRoundsAll <= 1) {
    finishBtn.textContent = '✅ ชงเสร็จแล้ว (ไปดูคิวชงน้ำ)';
  } else if (remainingRoundsAll > 1) {
    if (groups.length === 1) {
      finishBtn.textContent = `✅ ชงรอบที่ ${doneRoundsAll + 1} เสร็จแล้ว (เริ่มรอบที่ ${doneRoundsAll + 2})`;
    } else {
      finishBtn.textContent = `✅ ชงเสร็จเพิ่ม 1 รอบ (${doneRoundsAll + 1}/${totalRoundsAll} รอบ)`;
    }
  } else if (remainingRoundsAll === 1) {
    finishBtn.textContent = `✅ ชงรอบสุดท้ายเสร็จแล้ว (${totalRoundsAll}/${totalRoundsAll} • จบคิวนี้)`;
  } else {
    finishBtn.textContent = '✅ ชงครบทุกรอบแล้ว → ไปดูคิวชงน้ำ';
  }

  groups.forEach((group) => {
    const doneForGroup = Math.min(group.repeatCount, Number(state.batchProgress[group.id] || 0));
    const isGroupAllDone = doneForGroup >= group.repeatCount;

    const card = document.createElement('div');
    card.className = `batch-card ${totalRoundsAll > 1 && isGroupAllDone ? 'batch-all-done' : ''}`;

    const repeatBadge =
      group.repeatCount > 1
        ? `<span class="batch-repeat-pill">${doneForGroup}/${group.repeatCount} รอบ</span>`
        : '';

    // แถบติดตามรอบ (แสดงเมื่อมีมากกว่า 1 รอบทั้งหมด เช่น 6,000ml 2 รอบ หรือ 2 การ์ดไม่เท่ากัน)
    let roundTrackerHtml = '';
    if (totalRoundsAll > 1) {
      let pillsHtml = '';
      for (let r = 1; r <= group.repeatCount; r++) {
        let cls = 'upcoming';
        let label = group.repeatCount > 1 ? `○ รอบที่ ${r}` : '○ รอชง';
        if (r <= doneForGroup) {
          cls = 'done';
          label = group.repeatCount > 1 ? `✅ รอบที่ ${r}` : '✅ ชงเสร็จแล้ว';
        } else if (r === doneForGroup + 1) {
          cls = 'current';
          label = group.repeatCount > 1 ? `⏳ รอบที่ ${r} (กำลังชง)` : '⏳ รอชงรอบนี้';
        }
        pillsHtml += `<button type="button" class="round-pill ${cls}" data-round-group="${group.id}" data-round-idx="${r}">${label}</button>`;
      }

      const roundBtnLabel = isGroupAllDone
        ? `✅ ครบ ${group.repeatCount} รอบแล้ว`
        : group.repeatCount > 1
        ? `✅ จบรอบที่ ${doneForGroup + 1}`
        : state.vesselMode === 'pitcher'
        ? '✅ ชงเหยือกนี้เสร็จแล้ว'
        : '✅ ชงหม้อนี้เสร็จแล้ว';

      roundTrackerHtml = `
        <div class="round-tracker-bar">
          <div class="round-pills-wrap">${pillsHtml}</div>
          <button type="button" class="btn-round-done ${isGroupAllDone ? 'is-completed' : ''}" data-complete-group="${group.id}">
            ${roundBtnLabel}
          </button>
        </div>
      `;
    }

    let runningTotalG = 0;
    let rowsHtml = '';
    group.calc.items.forEach((item, iIdx) => {
      const checkKey = `${group.id}_ing_${iIdx}`;
      const isChecked = state.checkedKeys.has(checkKey);
      const sweetBadge =
        item.adjustBySweetness && state.sweetnessPct !== 100
          ? `<span class="sweet-adjusted-tag">หวาน ${state.sweetnessPct}% (ปกติ ${formatWeight(item.baseScaledWeightG)}g)</span>`
          : '';

      runningTotalG += item.weightG;
      const displayNum = isCumulative ? formatWeight(runningTotalG) : formatWeight(item.weightG);
      const prefixHtml = isCumulative ? '<span class="cum-prefix">ถึง</span>' : '';
      // ในโหมดสะสม แสดงยอดเติมเพิ่มละเอียด 0.1g เพื่อให้บวกเลขแล้วตรงกับยอดสะสมไม่สับสน
      const metaText = isCumulative
        ? `เติมเพิ่ม +${formatSmartNum(item.weightG)} g • ปริมาตรจริง ≈ ${formatSmartNum(item.realVolumeMl)} ml`
        : `ปริมาตรจริงเมื่อละลาย ≈ ${formatSmartNum(item.realVolumeMl)} ml`;
      const rightSubText = isCumulative ? 'ตัวเลขรวมบนตาชั่ง' : 'ชั่งบนตาชั่ง';

      rowsHtml += `
        <li class="ing-row ${isChecked ? 'checked' : ''}" data-check-key="${checkKey}">
          <div class="ing-left">
            <span class="check-circle">✓</span>
            <div>
              <div class="ing-name">${escapeHtml(item.name)}${sweetBadge}</div>
              <div class="ing-meta">${metaText}</div>
            </div>
          </div>
          <div class="ing-right">
            ${prefixHtml}<span class="ing-weight-num">${displayNum}</span>
            <span class="ing-weight-unit">g</span>
            <div class="ing-real-vol">${rightSubText}</div>
          </div>
        </li>
      `;
    });

    // Hot Water Row (แบบ ก: บวกรวมค่าชดเชยน้ำประจำสูตรลงในแถวน้ำร้อน พร้อมอธิบายชัดใต้บรรทัด)
    const waterKey = `${group.id}_water`;
    const waterChecked = state.checkedKeys.has(waterKey);
    const compText =
      group.calc.waterCompMl > 0
        ? `น้ำสุทธิ ${formatSmartNum(group.calc.netHotWaterMl)} g + ชดเชยน้ำสูตร +${formatSmartNum(group.calc.waterCompMl)} g`
        : `น้ำสุทธิ ${formatSmartNum(group.calc.netHotWaterMl)} g`;

    const pitcherHint = group.showPitcherMark
      ? `<div><span class="pitcher-line-hint">หรือเทน้ำร้อนปรับระดับในเหยือก (รวมชดเชย +${formatSmartNum(group.calc.waterCompMl)} ml แล้ว)</span></div>`
      : '';

    runningTotalG += group.calc.hotWaterWeighG;
    const waterDisplayNum = isCumulative
      ? formatWeight(runningTotalG)
      : formatWeight(group.calc.hotWaterWeighG);
    const waterPrefixHtml = isCumulative ? '<span class="cum-prefix">ถึง</span>' : '';
    const waterMetaText = isCumulative
      ? `เติมน้ำร้อนเพิ่ม +${formatSmartNum(group.calc.hotWaterWeighG)} g (${compText})`
      : compText;
    const waterRightSub = isCumulative ? 'ยอดรวมสุดท้ายบนตาชั่ง' : 'ชั่งรวมชดเชยแล้ว';

    rowsHtml += `
      <li class="ing-row water-row ${waterChecked ? 'checked' : ''}" data-check-key="${waterKey}">
        <div class="ing-left">
          <span class="check-circle">✓</span>
          <div>
            <div class="ing-name">💧 น้ำร้อน</div>
            <div class="ing-meta">${waterMetaText}</div>
            ${pitcherHint}
          </div>
        </div>
        <div class="ing-right">
          ${waterPrefixHtml}<span class="ing-weight-num">${waterDisplayNum}</span>
          <span class="ing-weight-unit">g</span>
          <div class="ing-real-vol">${waterRightSub}</div>
        </div>
      </li>
    `;

    card.innerHTML = `
      <div class="batch-card-header">
        <div class="batch-badge">
          <span>${group.title}</span>
          ${repeatBadge}
        </div>
        <span class="batch-vol-pill">ได้น้ำพร้อมกรอก ${formatSmartNum(group.volumeMl)} ml / รอบ</span>
      </div>
      ${roundTrackerHtml}
      <ul class="ing-checklist">
        ${rowsHtml}
      </ul>
    `;

    // Bind row tap-to-check
    card.querySelectorAll('.ing-row').forEach((rowEl) => {
      rowEl.addEventListener('click', () => {
        const key = rowEl.getAttribute('data-check-key');
        if (state.checkedKeys.has(key)) {
          state.checkedKeys.delete(key);
        } else {
          state.checkedKeys.add(key);
        }
        rowEl.classList.toggle('checked');
      });
    });

    // Bind round pills & per-card finish button
    card.querySelectorAll('.round-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const gid = pill.getAttribute('data-round-group');
        const rIdx = parseInt(pill.getAttribute('data-round-idx'), 10);
        toggleRoundPill(gid, rIdx, groups);
      });
    });

    const roundDoneBtn = card.querySelector('[data-complete-group]');
    if (roundDoneBtn) {
      roundDoneBtn.addEventListener('click', () => {
        const gid = roundDoneBtn.getAttribute('data-complete-group');
        if (isGroupAllDone) {
          // กดปุ่มตอนครบแล้ว -> ย้อนกลับ 1 รอบเผื่อกดพลาด
          state.batchProgress[gid] = Math.max(0, group.repeatCount - 1);
          syncBatchProgressToQueue(groups);
          renderQueue();
          renderCalculator();
          showToast('ย้อนสถานะกลับไป 1 รอบแล้ว');
        } else {
          completeRoundForGroup(gid, groups);
        }
      });
    }

    outputArea.appendChild(card);
  });
}

// ==================== QUEUE TAB ====================
function computeQueueItemBatches(item) {
  const liveRecipe = state.recipes.find((r) => r.id === item.recipeId);
  if (!liveRecipe) return null;
  const vesselOpts = {
    vesselMode: item.vesselMode || state.vesselMode,
    potMaxMl: item.potMaxMl || state.potMaxMl,
    potSplitStyle: item.potSplitStyle || state.potSplitStyle
  };
  return buildVesselBatches(liveRecipe, item.totalVolumeMl, item.sweetnessPct ?? 100, vesselOpts);
}

function addCurrentToQueue() {
  const recipe = getSelectedRecipe();
  const totalVol = getCurrentTotalVolumeMl();
  if (!recipe || totalVol <= 0) {
    showToast('กรุณาระบุจำนวนขวดก่อนเพิ่มเข้าคิว');
    return;
  }

  const q200 = state.inputMode === 'bottles' ? Math.max(0, Math.floor(Number(state.qty200) || 0)) : 0;
  const q120 = state.inputMode === 'bottles' ? Math.max(0, Math.floor(Number(state.qty120) || 0)) : 0;

  const groups = buildVesselBatches(recipe, totalVol, state.sweetnessPct);
  const aggregatedIngredients = {};
  let totalHotWaterG = 0;

  groups.forEach((g) => {
    const mult = g.repeatCount;
    g.calc.items.forEach((it) => {
      aggregatedIngredients[it.name] = (aggregatedIngredients[it.name] || 0) + it.weightG * mult;
    });
    totalHotWaterG += g.calc.hotWaterWeighG * mult;
  });

  const totalRounds = getTotalRounds(groups);
  const newUid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  state.queue.push({
    uid: newUid,
    status: 'pending',
    doneRounds: 0,
    totalRounds,
    batchProgress: {},
    vesselMode: state.vesselMode,
    potMaxMl: state.potMaxMl,
    potSplitStyle: state.potSplitStyle,
    recipeId: recipe.id,
    recipeName: recipe.name,
    recipeIcon: recipe.icon,
    qty200: q200,
    qty120: q120,
    inputMode: state.inputMode,
    totalVolumeMl: totalVol,
    sweetnessPct: state.sweetnessPct,
    ingredientsMap: aggregatedIngredients,
    hotWaterG: totalHotWaterG
  });

  state.activeQueueUid = newUid;
  state.batchProgress = {};
  saveQueue();
  renderQueue();
  renderCalculator();
  showToast(`เพิ่ม "${recipe.name} (${formatInt(totalVol)} ml • ${totalRounds} รอบ)" เข้าคิวชงน้ำแล้ว`);
}

function loadQueueItemIntoCalculator(item) {
  const recipeExists = state.recipes.some((r) => r.id === item.recipeId);
  if (!recipeExists) {
    showToast('ไม่พบสูตรนี้ในคลังสูตรแล้ว');
    return;
  }

  state.selectedRecipeId = item.recipeId;
  state.activeQueueUid = item.uid;
  state.inputMode = item.inputMode || 'bottles';
  state.sweetnessPct = item.sweetnessPct ?? 100;
  state.checkedKeys.clear();

  // คืนค่าภาชนะและสถานะรอบที่ชงค้างไว้ของคิวนี้
  if (item.vesselMode) {
    state.vesselMode = item.vesselMode;
    document.querySelectorAll('.vessel-card').forEach((c) => {
      c.classList.toggle('active', c.getAttribute('data-vessel') === state.vesselMode);
    });
  }
  if (item.potMaxMl) {
    state.potMaxMl = Math.max(500, Number(item.potMaxMl));
    document.getElementById('potMaxMl').value = state.potMaxMl;
  }
  if (item.potSplitStyle) {
    state.potSplitStyle = item.potSplitStyle;
    document.getElementById('potSplitStyle').value = state.potSplitStyle;
  }

  state.batchProgress = item.status === 'done' ? {} : cloneDeep(item.batchProgress || {});

  // Sync input mode UI
  document.querySelectorAll('#inputModeToggle .seg-btn').forEach((b) =>
    b.classList.toggle('active', b.getAttribute('data-mode') === state.inputMode)
  );
  document.getElementById('bottleInputArea').classList.toggle('hidden', state.inputMode !== 'bottles');
  document.getElementById('volumeInputArea').classList.toggle('hidden', state.inputMode !== 'volume');

  if (state.inputMode === 'bottles') {
    state.qty200 = item.qty200 || 0;
    state.qty120 = item.qty120 || 0;
    document.getElementById('qty200').value = state.qty200;
    document.getElementById('qty120').value = state.qty120;
  } else {
    state.directVolumeMl = item.totalVolumeMl || 0;
    document.getElementById('directVolumeMl').value = state.directVolumeMl;
  }

  // Sync sweetness pills
  document.querySelectorAll('#sweetnessPills .sweet-btn').forEach((btn) => {
    btn.classList.toggle('active', parseInt(btn.getAttribute('data-sweet'), 10) === state.sweetnessPct);
  });

  switchTab('calc');
  renderRecipeSelector();
  renderCalculator();
  window.scrollTo({ top: 0, behavior: 'smooth' });

  const doneR = Number(item.doneRounds || 0);
  const totalR = Number(item.totalRounds || 1);
  if (item.status === 'partial' && totalR > 1) {
    showToast(`เปิดชงต่อ "${item.recipeName}" (เริ่มรอบที่ ${doneR + 1}/${totalR})`);
  } else {
    showToast(`เปิดสูตร "${item.recipeName}" สำหรับชงตามคิวแล้ว`);
  }
}

function renderQueue() {
  const pendingCount = state.queue.filter((q) => q.status !== 'done').length;
  const badge = document.getElementById('queueBadge');
  if (pendingCount > 0) {
    badge.textContent = pendingCount;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  const emptyEl = document.getElementById('queueEmptyState');
  const contentEl = document.getElementById('queueContent');

  if (state.queue.length === 0) {
    emptyEl.classList.remove('hidden');
    contentEl.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  contentEl.classList.remove('hidden');

  let sum200 = 0;
  let sum120 = 0;
  let sumVolMl = 0;
  const grandIngredients = {};
  let grandHotWaterG = 0;

  state.queue.forEach((item) => {
    sum200 += item.qty200 || 0;
    sum120 += item.qty120 || 0;
    sumVolMl += item.totalVolumeMl || 0;

    // คำนวณยอดวัตถุดิบแบบสดจากสูตรปัจจุบัน + กรองเฉพาะรอบที่ยังเหลือ (ถ้าเลือกโหมด remaining)
    const liveGroups = computeQueueItemBatches(item);
    if (liveGroups && liveGroups.length > 0) {
      liveGroups.forEach((g) => {
        const doneForGroup =
          item.status === 'done'
            ? g.repeatCount
            : Math.min(g.repeatCount, Number(item.batchProgress?.[g.id] || 0));
        const mult =
          state.queueTotalsFilter === 'all'
            ? g.repeatCount
            : Math.max(0, g.repeatCount - doneForGroup);
        if (mult <= 0) return;

        g.calc.items.forEach((it) => {
          grandIngredients[it.name] = (grandIngredients[it.name] || 0) + it.weightG * mult;
        });
        grandHotWaterG += g.calc.hotWaterWeighG * mult;
      });
    } else {
      // Fallback กรณีสูตรถูกลบไปแล้ว
      if (state.queueTotalsFilter === 'all' || item.status !== 'done') {
        grandHotWaterG += item.hotWaterG || 0;
        Object.entries(item.ingredientsMap || {}).forEach(([ingName, weight]) => {
          grandIngredients[ingName] = (grandIngredients[ingName] || 0) + weight;
        });
      }
    }
  });

  const doneOrderCount = state.queue.filter((q) => q.status === 'done').length;

  document.getElementById('queueBottleSummary').innerHTML = `
    <div class="q-stat-card">
      <div class="q-stat-label">สถานะคิวทั้งหมด</div>
      <div class="q-stat-val">รอชง ${pendingCount} / เสร็จ ${doneOrderCount}</div>
    </div>
    <div class="q-stat-card">
      <div class="q-stat-label">รวมขวดใหญ่ 200 ml</div>
      <div class="q-stat-val">${formatInt(sum200)} ใบ</div>
    </div>
    <div class="q-stat-card">
      <div class="q-stat-label">รวมขวดเล็ก 120 ml</div>
      <div class="q-stat-val">${formatInt(sum120)} ใบ</div>
    </div>
    <div class="q-stat-card">
      <div class="q-stat-label">ปริมาตรเครื่องดื่มรวม</div>
      <div class="q-stat-val">${(sumVolMl / 1000).toFixed(2)} ลิตร</div>
    </div>
  `;

  // Orders list
  const ordersList = document.getElementById('queueOrdersList');
  ordersList.innerHTML = '';
  state.queue.forEach((item) => {
    const liveGroups = computeQueueItemBatches(item);
    const totalR = liveGroups ? getTotalRounds(liveGroups) : Number(item.totalRounds || 1);
    const doneR =
      item.status === 'done'
        ? totalR
        : liveGroups
        ? getDoneRounds(liveGroups, item.batchProgress)
        : Number(item.doneRounds || 0);

    const isDone = item.status === 'done';
    const isPartial = !isDone && doneR > 0 && doneR < totalR;

    const descParts = [];
    if (item.inputMode === 'bottles') {
      if (item.qty200 > 0) descParts.push(`200ml × ${item.qty200}`);
      if (item.qty120 > 0) descParts.push(`120ml × ${item.qty120}`);
    }
    descParts.push(`รวม ${formatInt(item.totalVolumeMl)} ml`);
    if (totalR > 1) descParts.push(`แบ่ง ${totalR} รอบ`);
    if (item.sweetnessPct !== 100) descParts.push(`หวาน ${item.sweetnessPct}%`);

    let statusBadge = `<span class="queue-status-badge pending">🔴 ยังไม่ได้ทำ</span>`;
    let cardClass = 'is-pending';
    let tapHint = 'แตะที่รายการเพื่อไปหน้าคำนวณชงสูตรนี้ →';

    if (isDone) {
      statusBadge =
        totalR > 1
          ? `<span class="queue-status-badge done">✅ ชงเสร็จแล้ว (${totalR}/${totalR} รอบ)</span>`
          : `<span class="queue-status-badge done">✅ ชงเสร็จแล้ว</span>`;
      cardClass = 'is-done';
      tapHint = 'แตะเพื่อเปิดดู/ชงซ้ำ';
    } else if (isPartial) {
      statusBadge = `<span class="queue-status-badge partial">🟠 ชงแล้ว ${doneR}/${totalR} รอบ</span>`;
      cardClass = 'is-partial';
      tapHint = `แตะเพื่อไปชงต่อรอบที่ ${doneR + 1}/${totalR} →`;
    }

    const liveRecipe = state.recipes.find((r) => r.id === item.recipeId);
    const displayName = liveRecipe ? liveRecipe.name : item.recipeName;
    const displayIcon = liveRecipe ? liveRecipe.icon : item.recipeIcon;

    const div = document.createElement('div');
    div.className = `queue-order-item ${cardClass}`;
    div.innerHTML = `
      <div class="qo-main">
        <div class="qo-title">
          ${renderDrinkIconHtml(item.recipeId, displayIcon)}
          <span>${escapeHtml(displayName)}</span>
          ${statusBadge}
        </div>
        <div class="qo-sub">${descParts.join(' • ')}</div>
        <div class="qo-tap-hint">${tapHint}</div>
      </div>
      <div class="qo-actions">
        <button type="button" class="btn-danger-outline btn-sm" data-remove-uid="${item.uid}">ลบ</button>
      </div>
    `;

    div.addEventListener('click', () => {
      loadQueueItemIntoCalculator(item);
    });

    div.querySelector('[data-remove-uid]').addEventListener('click', (e) => {
      e.stopPropagation();
      state.queue = state.queue.filter((q) => q.uid !== item.uid);
      if (state.activeQueueUid === item.uid) {
        state.activeQueueUid = null;
        state.batchProgress = {};
      }
      saveQueue();
      renderQueue();
      renderCalculator();
    });
    ordersList.appendChild(div);
  });

  // Grand Totals Table
  const totalsContainer = document.getElementById('queueIngredientsTotals');
  const sortedIngs = Object.entries(grandIngredients).sort((a, b) => b[1] - a[1]);

  if (sortedIngs.length === 0 && grandHotWaterG <= 0) {
    totalsContainer.innerHTML = `
      <div class="empty-state" style="padding:24px 12px;">
        <p style="font-weight:600;color:#15803d;">🎉 ชงครบทุกรายการในคิวแล้ว!</p>
        <p class="muted-xs">สลับไปดูแท็บ "รวมทั้งหมด" เพื่อดูยอดวัตถุดิบรวมทั้งวัน</p>
      </div>
    `;
    return;
  }

  let rows = sortedIngs
    .map(
      ([name, w]) => `
      <tr>
        <td><strong>${escapeHtml(name)}</strong></td>
        <td style="text-align:right;font-weight:700;font-size:1.05rem;">${formatSmartNum(w)} g</td>
      </tr>
    `
    )
    .join('');

  rows += `
    <tr style="background:#f0f9ff;">
      <td><strong>💧 น้ำร้อนรวม (รวมชดเชยแล้ว)</strong></td>
      <td style="text-align:right;font-weight:700;color:#0369a1;font-size:1.05rem;">${formatSmartNum(grandHotWaterG)} g</td>
    </tr>
  `;

  totalsContainer.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>วัตถุดิบ</th>
          <th style="text-align:right;">น้ำหนักชั่งรวม (กรัม)</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

// ==================== MASTER RECIPES & FACTORS TAB ====================
function renderRecipesManager() {
  const listEl = document.getElementById('masterRecipesList');
  listEl.innerHTML = '';

  state.recipes.forEach((recipe) => {
    const sample = calculateSingleBatch(recipe, recipe.baseVolumeMl, 100);
    const comp3000 = Number(recipe.waterCompPer3000Ml ?? getDefaultWaterCompForRecipe(recipe.id)) || 0;
    const ingLines = recipe.ingredients
      .map(
        (ing) => `
        <li>
          <span>${escapeHtml(ing.name)} ${ing.adjustBySweetness ? '<small style="color:#d97706;">(ลดตามหวาน)</small>' : ''}</span>
          <strong>${formatSmartNum(ing.weightG)} g</strong>
        </li>
      `
      )
      .join('');

    const waterLabel =
      recipe.waterMode === 'manual'
        ? `น้ำร้อนตั้งต้น ${formatSmartNum(recipe.manualWaterG)} g (+ ชดเชย ${formatInt(comp3000)} ml / 3,000 ml)`
        : `น้ำร้อนรวมชดเชย: ~${formatSmartNum(sample.hotWaterWeighG)} g (ชดเชย +${formatInt(comp3000)} ml / 3,000 ml)`;

    const card = document.createElement('div');
    card.className = 'mr-card';
    card.innerHTML = `
      <div>
        <div class="mr-head">
          <div class="mr-title">
            <span>${renderDrinkIconHtml(recipe.id, recipe.icon)}</span>
            <span>${escapeHtml(recipe.name)}</span>
          </div>
          <span class="muted-xs">สูตร ${formatInt(recipe.baseVolumeMl)} ml</span>
        </div>
        <ul class="mr-ing-summary">
          ${ingLines}
          <li class="mr-water-line">
            <span>💧 ${waterLabel}</span>
          </li>
        </ul>
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn-secondary btn-sm" style="flex:1;" data-edit-id="${recipe.id}">✏️ แก้ไขสูตร</button>
        <button type="button" class="btn-ghost btn-sm" data-use-id="${recipe.id}">เลือกชง →</button>
      </div>
    `;

    card.querySelector('[data-edit-id]').addEventListener('click', () => openRecipeModal(recipe.id));
    card.querySelector('[data-use-id]').addEventListener('click', () => {
      state.selectedRecipeId = recipe.id;
      onManualOrderEdited();
      switchTab('calc');
      renderRecipeSelector();
      renderCalculator();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    listEl.appendChild(card);
  });

  renderYieldFactorsTable();
}

function renderYieldFactorsTable() {
  const wrap = document.getElementById('yieldFactorsTableWrap');
  const rows = state.factors
    .map(
      (f) => `
      <tr>
        <td><strong>${escapeHtml(f.name)}</strong></td>
        <td>
          <input type="number" class="factor-input" step="0.001" min="0.1" max="1.5" data-factor-id="${f.id}" value="${f.factor}" />
          <span class="muted-xs">ml / g</span>
        </td>
        <td class="muted-sm">${escapeHtml(f.note)}</td>
      </tr>
    `
    )
    .join('');

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>ประเภทวัตถุดิบ</th>
          <th>ตัวคูณปริมาตรจริง (Yield Factor)</th>
          <th>คำอธิบายหลักความหนาแน่น</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  wrap.querySelectorAll('.factor-input').forEach((input) => {
    input.addEventListener('change', () => {
      const id = input.getAttribute('data-factor-id');
      const val = parseFloat(input.value);
      if (!isNaN(val) && val > 0) {
        const target = state.factors.find((f) => f.id === id);
        if (target) {
          target.factor = val;
          saveFactors();
          renderCalculator();
          renderQueue();
          renderRecipesManager();
          showToast(`อัปเดตตัวคูณ "${target.name}" เป็น ${val} ml/g แล้ว`);
        }
      }
    });
  });
}

// ==================== MODAL: CREATE / EDIT RECIPE ====================
function openRecipeModal(recipeId = null) {
  const modal = document.getElementById('recipeModal');
  const isEdit = Boolean(recipeId);
  const recipe = isEdit
    ? state.recipes.find((r) => r.id === recipeId)
    : {
        id: '',
        name: '',
        icon: '🧋',
        color: '#0f766e',
        baseVolumeMl: 2000,
        waterMode: 'auto',
        manualWaterG: 500,
        waterCompPer3000Ml: 60,
        note: '',
        ingredients: [
          { name: 'น้ำตาลทราย', weightG: 150, category: 'sugar', adjustBySweetness: true },
          { name: 'น้ำชาสกัด', weightG: 1000, category: 'liquid_base', adjustBySweetness: false }
        ]
      };

  if (!recipe) return;

  document.getElementById('modalTitle').textContent = isEdit
    ? `แก้ไขสูตร: ${recipe.name}`
    : 'เพิ่มสูตรเครื่องดื่มใหม่';
  document.getElementById('editRecipeId').value = recipe.id || '';
  document.getElementById('editRecipeName').value = recipe.name || '';
  document.getElementById('editRecipeIcon').value = recipe.icon || '🧋';
  document.getElementById('editRecipeColor').value = recipe.color || '#0f766e';
  document.getElementById('editBaseVolume').value = recipe.baseVolumeMl || 2000;
  document.getElementById('editRecipeNote').value = recipe.note || '';
  document.getElementById('editManualWater').value = recipe.manualWaterG ?? 500;
  document.getElementById('editWaterComp3000').value =
    recipe.waterCompPer3000Ml ?? getDefaultWaterCompForRecipe(recipe.id);

  const waterRadios = document.querySelectorAll('input[name="waterMode"]');
  waterRadios.forEach((r) => {
    r.checked = r.value === (recipe.waterMode || 'auto');
  });

  const deleteBtn = document.getElementById('btnDeleteRecipe');
  if (isEdit && state.recipes.length > 1) {
    deleteBtn.classList.remove('hidden');
  } else {
    deleteBtn.classList.add('hidden');
  }

  const ingContainer = document.getElementById('modalIngredientsList');
  ingContainer.innerHTML = '';
  recipe.ingredients.forEach((ing) => appendModalIngredientRow(ing));

  updateModalWaterPreview();
  modal.classList.remove('hidden');
}

function appendModalIngredientRow(ing = { name: '', weightG: 100, category: 'liquid_base', adjustBySweetness: false }) {
  const container = document.getElementById('modalIngredientsList');
  const row = document.createElement('div');
  row.className = 'modal-ing-row';

  const optionsHtml = state.factors
    .map(
      (f) =>
        `<option value="${f.id}" ${f.id === ing.category ? 'selected' : ''}>${escapeHtml(f.name)} (×${f.factor})</option>`
    )
    .join('');

  row.innerHTML = `
    <input type="text" class="m-ing-name" placeholder="ชื่อวัตถุดิบ" value="${escapeHtml(ing.name)}" required />
    <input type="number" class="m-ing-weight" placeholder="กรัม (g)" min="0" step="0.1" value="${ing.weightG}" required />
    <select class="m-ing-cat">${optionsHtml}</select>
    <label class="sweet-check-label" title="ติ๊กเพื่อให้ลดวัตถุดิบนี้เมื่อลูกค้าสั่งหวานน้อย">
      <input type="checkbox" class="m-ing-sweet" ${ing.adjustBySweetness ? 'checked' : ''} />
      <span>ลดตาม % หวาน</span>
    </label>
    <button type="button" class="btn-remove-ing" title="ลบแถวนี้">✕</button>
  `;

  const catSelect = row.querySelector('.m-ing-cat');
  const sweetCheck = row.querySelector('.m-ing-sweet');
  catSelect.addEventListener('change', () => {
    sweetCheck.checked = catSelect.value === 'sugar';
    updateModalWaterPreview();
  });

  row.querySelectorAll('input, select').forEach((el) => {
    el.addEventListener('input', updateModalWaterPreview);
  });

  row.querySelector('.btn-remove-ing').addEventListener('click', () => {
    if (container.querySelectorAll('.modal-ing-row').length > 1) {
      row.remove();
      updateModalWaterPreview();
    } else {
      showToast('ต้องมีวัตถุดิบอย่างน้อย 1 รายการ');
    }
  });

  container.appendChild(row);
}

function readModalDraftRecipe() {
  const baseVolumeMl = Number(document.getElementById('editBaseVolume').value) || 2000;
  const waterMode = document.querySelector('input[name="waterMode"]:checked')?.value || 'auto';
  const manualWaterG = Number(document.getElementById('editManualWater').value) || 0;
  const waterCompPer3000Ml = Math.max(0, Number(document.getElementById('editWaterComp3000').value) || 0);

  const ingredients = [];
  document.querySelectorAll('#modalIngredientsList .modal-ing-row').forEach((row) => {
    const name = row.querySelector('.m-ing-name').value.trim();
    const weightG = parseFloat(row.querySelector('.m-ing-weight').value) || 0;
    const category = row.querySelector('.m-ing-cat').value;
    const adjustBySweetness = row.querySelector('.m-ing-sweet').checked;
    if (name) {
      ingredients.push({ name, weightG, category, adjustBySweetness });
    }
  });

  return {
    baseVolumeMl,
    waterMode,
    manualWaterG,
    waterCompPer3000Ml,
    ingredients
  };
}

function updateModalWaterPreview() {
  const draft = readModalDraftRecipe();
  const manualRow = document.getElementById('manualWaterRow');
  manualRow.classList.toggle('hidden', draft.waterMode !== 'manual');

  const calcBase = calculateSingleBatch(draft, draft.baseVolumeMl, 100);
  const calc3000 = calculateSingleBatch(draft, 3000, 100);
  const preview = document.getElementById('modalWaterPreview');

  if (draft.waterMode === 'auto') {
    preview.innerHTML = `
      📊 ต่อสูตร ${formatInt(draft.baseVolumeMl)} ml: ปริมาตรวัตถุดิบ ≈ <strong>${formatSmartNum(calcBase.totalIngredientsRealVolMl)} ml</strong> •
      น้ำร้อนสุทธิ <strong>${formatSmartNum(calcBase.netHotWaterMl)} g</strong> + ชดเชย <strong>+${formatSmartNum(calcBase.waterCompMl)} g</strong> = <strong>${formatSmartNum(calcBase.hotWaterWeighG)} g</strong>
      <br/>🍲 ถ้าชงหม้อ 3,000 ml: ชั่งน้ำร้อนรวม = <strong>${formatSmartNum(calc3000.hotWaterWeighG)} g</strong> (รวมชดเชย +${formatInt(draft.waterCompPer3000Ml)} g)
    `;
  } else {
    preview.innerHTML = `
      📊 ใช้น้ำร้อนตั้งต้น = <strong>${formatSmartNum(draft.manualWaterG)} g</strong> ต่อสูตร ${formatInt(draft.baseVolumeMl)} ml
      + ชดเชย <strong>+${formatSmartNum(calcBase.waterCompMl)} g</strong> (รวม <strong>${formatSmartNum(calcBase.hotWaterWeighG)} g</strong>)
    `;
  }
}

function closeRecipeModal() {
  document.getElementById('recipeModal').classList.add('hidden');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ==================== NAVIGATION & EVENTS ====================
function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    const active = b.getAttribute('data-tab') === tabId;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabId}`);
  });
}

function bindEvents() {
  // Main Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.getAttribute('data-tab'));
    });
  });

  // Quick edit current recipe
  document.getElementById('btnQuickEditRecipe').addEventListener('click', () => {
    openRecipeModal(state.selectedRecipeId);
  });

  // Input Mode Toggle (Bottles vs Direct Volume)
  document.querySelectorAll('#inputModeToggle .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.inputMode = btn.getAttribute('data-mode');
      document.querySelectorAll('#inputModeToggle .seg-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      document.getElementById('bottleInputArea').classList.toggle('hidden', state.inputMode !== 'bottles');
      document.getElementById('volumeInputArea').classList.toggle('hidden', state.inputMode !== 'volume');
      onManualOrderEdited();
      renderCalculator();
    });
  });

  // Stepper Buttons for 200ml & 120ml
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      const delta = parseInt(btn.getAttribute('data-delta'), 10);
      const input = document.getElementById(targetId);
      const nextVal = Math.max(0, (parseInt(input.value, 10) || 0) + delta);
      input.value = nextVal;
      state[targetId] = nextVal;
      onManualOrderEdited();
      renderCalculator();
    });
  });

  ['qty200', 'qty120'].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener('input', () => {
      state[id] = Math.max(0, parseInt(el.value, 10) || 0);
      onManualOrderEdited();
      renderCalculator();
    });
  });

  // Bottle Quick Presets
  document.querySelectorAll('[data-preset-200]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const p200 = parseInt(chip.getAttribute('data-preset-200'), 10);
      const p120 = parseInt(chip.getAttribute('data-preset-120'), 10);
      state.qty200 = p200;
      state.qty120 = p120;
      document.getElementById('qty200').value = p200;
      document.getElementById('qty120').value = p120;
      onManualOrderEdited();
      renderCalculator();
    });
  });

  document.getElementById('btnClearBottles').addEventListener('click', () => {
    resetCalculatorInputsToZero();
    renderCalculator();
  });

  // Direct Volume Input & Chips
  const directInput = document.getElementById('directVolumeMl');
  directInput.addEventListener('input', () => {
    state.directVolumeMl = Math.max(0, parseFloat(directInput.value) || 0);
    onManualOrderEdited();
    renderCalculator();
  });

  document.querySelectorAll('[data-vol]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const vol = parseInt(chip.getAttribute('data-vol'), 10);
      state.directVolumeMl = vol;
      directInput.value = vol;
      onManualOrderEdited();
      renderCalculator();
    });
  });

  // Sweetness Pills
  document.querySelectorAll('#sweetnessPills .sweet-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sweetnessPct = parseInt(btn.getAttribute('data-sweet'), 10);
      document.querySelectorAll('#sweetnessPills .sweet-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      onManualOrderEdited();
      renderCalculator();
    });
  });

  // Vessel Cards
  document.querySelectorAll('.vessel-card').forEach((card) => {
    card.addEventListener('click', () => {
      state.vesselMode = card.getAttribute('data-vessel');
      document.querySelectorAll('.vessel-card').forEach((c) =>
        c.classList.toggle('active', c === card)
      );
      state.batchProgress = {};
      state.checkedKeys.clear();
      savePrefs();
      renderCalculator();
    });
  });

  // Pot Max & Split Style (แก้ไขบั๊กพิมพ์เลขระหว่างแก้ไม่ดีดกลับ)
  const potMaxInput = document.getElementById('potMaxMl');
  potMaxInput.value = state.potMaxMl;
  potMaxInput.addEventListener('input', () => {
    const parsed = parseInt(potMaxInput.value, 10);
    if (!isNaN(parsed) && parsed >= 500) {
      state.potMaxMl = parsed;
      state.batchProgress = {};
      state.checkedKeys.clear();
      savePrefs();
      renderCalculator();
    }
  });
  potMaxInput.addEventListener('blur', () => {
    const parsed = parseInt(potMaxInput.value, 10);
    const clamped = isNaN(parsed) || parsed < 500 ? DEFAULT_POT_MAX_ML : parsed;
    state.potMaxMl = clamped;
    potMaxInput.value = clamped;
    savePrefs();
    renderCalculator();
  });

  const potSplitSelect = document.getElementById('potSplitStyle');
  potSplitSelect.value = state.potSplitStyle;
  potSplitSelect.addEventListener('change', () => {
    state.potSplitStyle = potSplitSelect.value;
    state.batchProgress = {};
    state.checkedKeys.clear();
    savePrefs();
    renderCalculator();
  });

  // Weigh Mode Buttons (Separate vs Cumulative)
  document.querySelectorAll('.weigh-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-weigh') === state.weighMode);
    btn.addEventListener('click', () => {
      state.weighMode = btn.getAttribute('data-weigh');
      document.querySelectorAll('.weigh-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      savePrefs();
      renderCalculator();
    });
  });

  // Rounding Buttons
  document.querySelectorAll('.round-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-round') === state.roundingMode);
    btn.addEventListener('click', () => {
      state.roundingMode = btn.getAttribute('data-round');
      document.querySelectorAll('.round-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      savePrefs();
      renderCalculator();
    });
  });

  // Sync saved vessel card active state
  document.querySelectorAll('.vessel-card').forEach((c) => {
    c.classList.toggle('active', c.getAttribute('data-vessel') === state.vesselMode);
  });

  // Queue Totals Filter Toggle (เฉพาะที่เหลือต้องชง vs รวมทั้งหมด)
  document.querySelectorAll('#queueTotalsFilter .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.queueTotalsFilter = btn.getAttribute('data-qfilter');
      document.querySelectorAll('#queueTotalsFilter .seg-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderQueue();
    });
  });

  // Finish Brew Button (ชงเสร็จทีละรอบ และรีเซ็ตเป็น 0 + เด้งไปหน้าคิวเมื่อครบทุกรอบ)
  document.getElementById('btnFinishBrew').addEventListener('click', () => {
    const recipe = getSelectedRecipe();
    const totalVol = getCurrentTotalVolumeMl();

    if (!recipe || totalVol <= 0) {
      switchTab('queue');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const groups = buildVesselBatches(recipe, totalVol, state.sweetnessPct);
    const totalRoundsAll = getTotalRounds(groups);
    const doneRoundsAll = getDoneRounds(groups, state.batchProgress);

    // หารอบถัดไปที่ยังไม่เสร็จ
    const nextGroup = groups.find(
      (g) => Number(state.batchProgress[g.id] || 0) < g.repeatCount
    );

    if (nextGroup && doneRoundsAll < totalRoundsAll) {
      completeRoundForGroup(nextGroup.id, groups);
    } else {
      // ครบทุกรอบอยู่แล้ว -> บันทึกจบและรีเซ็ตกลับไปหน้าคิว
      syncBatchProgressToQueue(groups);
      resetCalculatorInputsToZero();
      renderQueue();
      renderCalculator();
      switchTab('queue');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`ชง "${recipe.name}" เสร็จเรียบร้อยแล้ว! 🎉`);
    }
  });

  document.getElementById('btnAddToQueue').addEventListener('click', addCurrentToQueue);

  document.getElementById('btnClearQueue').addEventListener('click', () => {
    if (state.queue.length === 0) return;
    if (confirm('ต้องการล้างรายการในคิวชงน้ำทั้งหมดใช่หรือไม่?')) {
      state.queue = [];
      state.activeQueueUid = null;
      state.batchProgress = {};
      saveQueue();
      renderQueue();
      renderCalculator();
      showToast('ล้างคิวชงน้ำเรียบร้อยแล้ว');
    }
  });

  // Recipe Modal Events (รวมคลิกพื้นหลัง & กดปุ่ม Esc เพื่อปิด)
  const modalBackdrop = document.getElementById('recipeModal');
  document.getElementById('btnNewRecipe').addEventListener('click', () => openRecipeModal(null));
  document.getElementById('btnCloseModal').addEventListener('click', closeRecipeModal);
  document.getElementById('btnCancelModal').addEventListener('click', closeRecipeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeRecipeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalBackdrop.classList.contains('hidden')) {
      closeRecipeModal();
    }
  });

  document.getElementById('btnAddIngredientRow').addEventListener('click', () => {
    appendModalIngredientRow();
    updateModalWaterPreview();
  });

  document.querySelectorAll('input[name="waterMode"]').forEach((r) => {
    r.addEventListener('change', updateModalWaterPreview);
  });
  document.getElementById('editBaseVolume').addEventListener('input', updateModalWaterPreview);
  document.getElementById('editManualWater').addEventListener('input', updateModalWaterPreview);
  document.getElementById('editWaterComp3000').addEventListener('input', updateModalWaterPreview);

  document.getElementById('recipeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const existingId = document.getElementById('editRecipeId').value;
    const name = document.getElementById('editRecipeName').value.trim();
    const icon = document.getElementById('editRecipeIcon').value.trim() || '🧋';
    const color = document.getElementById('editRecipeColor').value || '#0f766e';
    const note = document.getElementById('editRecipeNote').value.trim();
    const draft = readModalDraftRecipe();

    if (!name || draft.ingredients.length === 0) {
      showToast('กรุณากรอกชื่อเมนูและวัตถุดิบอย่างน้อย 1 รายการ');
      return;
    }

    const payload = {
      id: existingId || 'custom_' + Date.now().toString(36),
      name,
      icon,
      color,
      baseVolumeMl: draft.baseVolumeMl,
      waterMode: draft.waterMode,
      manualWaterG: draft.manualWaterG,
      waterCompPer3000Ml: draft.waterCompPer3000Ml,
      note,
      ingredients: draft.ingredients
    };

    if (existingId) {
      const idx = state.recipes.findIndex((r) => r.id === existingId);
      if (idx !== -1) state.recipes[idx] = payload;
    } else {
      state.recipes.push(payload);
      state.selectedRecipeId = payload.id;
    }

    saveRecipes();
    closeRecipeModal();
    renderRecipeSelector();
    renderCalculator();
    renderQueue();
    renderRecipesManager();
    showToast(`บันทึกสูตร "${name}" เรียบร้อยแล้ว`);
  });

  document.getElementById('btnDeleteRecipe').addEventListener('click', () => {
    const id = document.getElementById('editRecipeId').value;
    const target = state.recipes.find((r) => r.id === id);
    if (!target || state.recipes.length <= 1) return;
    if (confirm(`ต้องการลบเมนู "${target.name}" ออกจากระบบใช่หรือไม่?`)) {
      state.recipes = state.recipes.filter((r) => r.id !== id);
      if (state.selectedRecipeId === id) {
        state.selectedRecipeId = state.recipes[0].id;
      }
      saveRecipes();
      closeRecipeModal();
      renderRecipeSelector();
      renderCalculator();
      renderQueue();
      renderRecipesManager();
      showToast(`ลบเมนู "${target.name}" แล้ว`);
    }
  });

  // Factors Reset & Backup / Restore
  document.getElementById('btnResetFactors').addEventListener('click', () => {
    if (confirm('คืนค่าตัวคูณความหนาแน่นทั้งหมดกลับเป็นค่ามาตรฐานใช่หรือไม่?')) {
      state.factors = cloneDeep(DEFAULT_YIELD_FACTORS);
      saveFactors();
      renderCalculator();
      renderQueue();
      renderRecipesManager();
      showToast('คืนค่าตัวคูณมาตรฐานเรียบร้อยแล้ว');
    }
  });

  document.getElementById('btnResetAllDefaults').addEventListener('click', () => {
    if (confirm('รีเซ็ตสูตรทั้งหมดกลับเป็น 7 สูตรตั้งต้นใช่หรือไม่? (เมนูที่เพิ่มเองจะถูกลบ)')) {
      state.recipes = cloneDeep(DEFAULT_RECIPES);
      state.factors = cloneDeep(DEFAULT_YIELD_FACTORS);
      state.potMaxMl = DEFAULT_POT_MAX_ML;
      state.selectedRecipeId = state.recipes[0].id;
      document.getElementById('potMaxMl').value = DEFAULT_POT_MAX_ML;
      saveRecipes();
      saveFactors();
      savePrefs();
      renderRecipeSelector();
      renderCalculator();
      renderQueue();
      renderRecipesManager();
      showToast('รีเซ็ตกลับเป็น 7 สูตรตั้งต้นเรียบร้อยแล้ว');
    }
  });

  document.getElementById('btnExportJson').addEventListener('click', () => {
    const data = {
      exportedAt: new Date().toISOString(),
      recipes: state.recipes,
      factors: state.factors
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bottle-drink-recipes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('inputImportJson').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.recipes) || parsed.recipes.length === 0) {
          throw new Error('Invalid format');
        }
        state.recipes = parsed.recipes.map((r) => ({
          ...r,
          waterCompPer3000Ml:
            r.waterCompPer3000Ml ?? getDefaultWaterCompForRecipe(r.id)
        }));
        if (Array.isArray(parsed.factors)) {
          state.factors = parsed.factors;
          saveFactors();
        }
        state.selectedRecipeId = state.recipes[0].id;
        saveRecipes();
        renderRecipeSelector();
        renderCalculator();
        renderQueue();
        renderRecipesManager();
        showToast('นำเข้าข้อมูลสูตรสำเร็จ!');
      } catch (err) {
        alert('ไฟล์ไม่ถูกต้อง กรุณาเลือกไฟล์ .json ที่ส่งออกจากระบบนี้');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });
}

// ==================== WAKE LOCK & OFFLINE SUPPORT ====================
function updateWakeLockButtonUI() {
  const btn = document.getElementById('btnWakeLock');
  if (!btn) return;
  const active = Boolean(state.wakeLockEnabled && state.wakeLockSentinel);
  btn.classList.toggle('active', active);
  btn.setAttribute('aria-pressed', String(active));
  btn.textContent = active ? '☀️ จอสว่างค้างอยู่' : '☀️ เปิดจอค้าง';
}

async function acquireWakeLock() {
  if (!('wakeLock' in navigator)) {
    state.wakeLockEnabled = false;
    updateWakeLockButtonUI();
    showToast('เบราว์เซอร์นี้ไม่รองรับการเปิดจอค้างอัตโนมัติ');
    return false;
  }
  try {
    state.wakeLockSentinel = await navigator.wakeLock.request('screen');
    state.wakeLockSentinel.addEventListener('release', () => {
      state.wakeLockSentinel = null;
      updateWakeLockButtonUI();
    });
    updateWakeLockButtonUI();
    return true;
  } catch (err) {
    state.wakeLockEnabled = false;
    state.wakeLockSentinel = null;
    updateWakeLockButtonUI();
    showToast('ไม่สามารถเปิดจอค้างได้ (ลองแตะปุ่มอีกครั้ง)');
    return false;
  }
}

async function releaseWakeLock() {
  state.wakeLockEnabled = false;
  if (state.wakeLockSentinel) {
    try {
      await state.wakeLockSentinel.release();
    } catch (_) {}
    state.wakeLockSentinel = null;
  }
  updateWakeLockButtonUI();
}

function initWakeLock() {
  const btn = document.getElementById('btnWakeLock');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    if (state.wakeLockEnabled) {
      await releaseWakeLock();
      showToast('ปิดโหมดจอค้างแล้ว');
    } else {
      state.wakeLockEnabled = true;
      const ok = await acquireWakeLock();
      if (ok) showToast('เปิดจอค้างตลอดขณะชงตวงแล้ว ☀️');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.wakeLockEnabled && !state.wakeLockSentinel) {
      acquireWakeLock();
    }
  });
}

function initOfflineAndSW() {
  const pill = document.getElementById('offlineStatusPill');
  const syncOnlineState = () => {
    if (pill) {
      pill.classList.toggle('hidden', navigator.onLine);
    }
  };
  window.addEventListener('online', () => {
    syncOnlineState();
    showToast('กลับมาออนไลน์แล้ว');
  });
  window.addEventListener('offline', () => {
    syncOnlineState();
    showToast('อยู่ในโหมดออฟไลน์ — ยังคำนวณสูตรได้ปกติ');
  });
  syncOnlineState();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('SW registration skipped:', err);
      });
    });
  }
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  bindEvents();
  initWakeLock();
  initOfflineAndSW();
  renderRecipeSelector();
  renderCalculator();
  renderQueue();
  renderRecipesManager();
});
