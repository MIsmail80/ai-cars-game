// ============================================================
//  i18n — UI languages
//  To add a language: add one entry to LANGS with the same keys.
//  Static texts in index.html are tagged with data-i18n (text),
//  data-i18n-html (trusted markup) or data-i18n-title (tooltip + aria-label).
// ============================================================

const LANGS = {
  ar: {
    label: 'العربية',
    dir: 'rtl',
    text: {
      level: 'المستوى', best: 'الأفضل', unit: 'كم/س', nitro: 'نيترو', health: 'صحة السيارة',
      mute: 'كتم الصوت (M)', pause: 'إيقاف مؤقت (P)',
      chooseCar: 'اختر السيارة والتراك', prevCar: 'السيارة السابقة', nextCar: 'السيارة التالية',
      chooseTrack: 'التراك', prevTrack: 'التراك السابق', nextTrack: 'التراك التالي',
      track_neon: 'طريق النيون', track_anas: 'تراك أنس', track_maryam: 'تراك مريم',
      cyan: 'سماوي', red: 'أحمر', orange: 'برتقالي', purple: 'بنفسجي',
      green: 'أخضر', pink: 'وردي', yellow: 'أصفر', white: 'أبيض', blue: 'أزرق', gold: 'دهبي', black: 'أسود',
      glossy: 'طلاء لامع', matte: 'طلاء مطفي',
      start: 'ابدأ السباق', bestScore: 'أفضل نتيجة', longestRun: 'أطول جولة',
      modelBy: 'الموديل بواسطة',
      chooseDriver: 'اختر المتسابق', driver: 'المتسابق', outfit: 'اللبس', done: 'تم', back: 'رجوع',
      prevDriver: 'المتسابق السابق', nextDriver: 'المتسابق التالي', dragToTurn: 'اسحب الشخصية عشان تلفها',
      driver_anas: 'أنس', driver_maryam: 'مريم',
      outfit_champion: 'بدلة البطل', outfit_lightning: 'بدلة البرق', outfit_pit: 'فريق الصيانة', outfit_street: 'جاكيت الشارع',
      outfit_rose: 'بدلة القلوب', outfit_galaxy: 'بدلة النجوم', outfit_mechanic: 'سالوبيت الورشة', outfit_paddock: 'جاكيت وتنورة',
      settings: 'الإعدادات', language: 'اللغة', timeOfDay: 'وقت الجولة',
      night: 'ليل', day: 'نهار', cycle: 'دورة',
      graphics: 'الرسوم', highQuality: 'جودة عالية', lowQuality: 'جودة منخفضة',
      gpu: 'كارت الشاشة',
      gpuHint: 'اللعبة شغالة على الكارت المدمج. لو جهازك فيه كارت أقوى، شغّلها من <b dir="ltr">play.bat</b>، أو من إعدادات ويندوز: الشاشة ← الرسومات ← ضيف المتصفح واختار «أداء عالي»، وبعدها اقفل المتصفح وافتحه.',
      howToPlay: 'طريقة اللعب',
      helpSteer: '<kbd>→</kbd> <kbd>←</kbd> ضغطة = حارة واحدة، ضغطة مطوّلة = لآخر الطريق',
      helpSpeed: '<kbd>↑</kbd> <kbd>↓</kbd> تسريع وفرامل &nbsp; <kbd>Space</kbd> نيترو',
      helpKeys: '<kbd>P</kbd> إيقاف &nbsp; <kbd>M</kbd> صوت',
      helpTouch: 'على الموبايل: المس يمين أو شمال الشاشة، وزر 🔥 للنيترو',
      helpCombo: 'الصواعق والمرور القريب يرفعوا المضاعف لحد ×5',
      helpHealth: 'كل خبطة تعطلك وتنقص صحة السيارة على قد قوتها، ولو خلصت تنتهي الجولة',
      helpRepair: 'علامة + الخضراء تصلّح السيارة، والزيت يخليك تنزلق',
      runOver: 'انتهت الجولة', newBest: '🏆 رقم قياسي جديد!',
      time: 'الوقت', distance: 'المسافة (م)', topSpeed: 'أعلى سرعة',
      carsPassed: 'سيارات متجاوزة', nearMisses: 'مرور قريب', bestCombo: 'أعلى مضاعف',
      playAgain: 'العب مرة أخرى', changeCar: 'تغيير السيارة أو التراك',
      paused: 'إيقاف مؤقت', resume: 'استكمال اللعب',
      pauseHint: 'أو اضغط <kbd>P</kbd> / <kbd>Esc</kbd>',
      go: 'انطلق!', levelUp: 'المستوى {n}', nearMiss: 'مرور قريب! +{n}',
    },
  },
  en: {
    label: 'English',
    dir: 'ltr',
    text: {
      level: 'Level', best: 'Best', unit: 'km/h', nitro: 'Nitro', health: 'Car health',
      mute: 'Mute (M)', pause: 'Pause (P)',
      chooseCar: 'Choose your car and track', prevCar: 'Previous car', nextCar: 'Next car',
      chooseTrack: 'Track', prevTrack: 'Previous track', nextTrack: 'Next track',
      track_neon: 'Neon Highway', track_anas: 'Anas Track', track_maryam: 'Maryam Track',
      cyan: 'Cyan', red: 'Red', orange: 'Orange', purple: 'Purple',
      green: 'Green', pink: 'Pink', yellow: 'Yellow', white: 'White', blue: 'Blue', gold: 'Gold', black: 'Black',
      glossy: 'Glossy paint', matte: 'Matte paint',
      start: 'Start race', bestScore: 'Best score', longestRun: 'Longest run',
      modelBy: 'Model by',
      chooseDriver: 'Choose your driver', driver: 'Driver', outfit: 'Outfit', done: 'Done', back: 'Back',
      prevDriver: 'Previous driver', nextDriver: 'Next driver', dragToTurn: 'Drag the driver to turn them',
      driver_anas: 'Anas', driver_maryam: 'Maryam',
      outfit_champion: 'Champion suit', outfit_lightning: 'Lightning suit', outfit_pit: 'Pit crew', outfit_street: 'Street jacket',
      outfit_rose: 'Hearts suit', outfit_galaxy: 'Galaxy suit', outfit_mechanic: 'Garage overalls', outfit_paddock: 'Jacket and skirt',
      settings: 'Settings', language: 'Language', timeOfDay: 'Time of day',
      night: 'Night', day: 'Day', cycle: 'Cycle',
      graphics: 'Graphics', highQuality: 'High quality', lowQuality: 'Low quality',
      gpu: 'Graphics card',
      gpuHint: 'The game is running on the integrated card. If your device has a stronger one, start the game with <b>play.bat</b>, or open Windows Settings: Display → Graphics, add your browser and pick “High performance”, then restart the browser.',
      howToPlay: 'How to play',
      helpSteer: '<kbd>←</kbd> <kbd>→</kbd> Tap = one lane, hold = all the way across',
      helpSpeed: '<kbd>↑</kbd> <kbd>↓</kbd> Accelerate and brake &nbsp; <kbd>Space</kbd> Nitro',
      helpKeys: '<kbd>P</kbd> Pause &nbsp; <kbd>M</kbd> Sound',
      helpTouch: 'On mobile: touch the left or right side, 🔥 for nitro',
      helpCombo: 'Lightning and near misses raise the multiplier up to ×5',
      helpHealth: 'Every hit slows you down and costs health, harder hits cost more. At zero the run ends',
      helpRepair: 'The green + repairs your car, oil makes you slide',
      runOver: 'Run over', newBest: '🏆 New record!',
      time: 'Time', distance: 'Distance (m)', topSpeed: 'Top speed',
      carsPassed: 'Cars passed', nearMisses: 'Near misses', bestCombo: 'Best combo',
      playAgain: 'Play again', changeCar: 'Change car or track',
      paused: 'Paused', resume: 'Resume',
      pauseHint: 'or press <kbd>P</kbd> / <kbd>Esc</kbd>',
      go: 'GO!', levelUp: 'Level {n}', nearMiss: 'Near miss! +{n}',
    },
  },
};

const DEFAULT_LANG = 'ar';
const STORAGE_KEY = 'nightRacerLang';

const saved = localStorage.getItem(STORAGE_KEY);
let lang = Object.hasOwn(LANGS, saved ?? '') ? saved : DEFAULT_LANG;

export const languages = Object.entries(LANGS).map(([id, { label, dir }]) => ({ id, label, dir }));
export const getLang = () => lang;

// t('levelUp', { n: 3 }) → "Level 3"
export function t(key, params = {}) {
  const text = LANGS[lang].text[key] ?? LANGS[DEFAULT_LANG].text[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => params[name]);
}

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = LANGS[lang].dir;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.title = t(el.dataset.i18nTitle);
    el.setAttribute('aria-label', el.title);
  }
}

const listeners = [];
export const onLangChange = fn => listeners.push(fn);

export function setLang(id) {
  lang = id;
  localStorage.setItem(STORAGE_KEY, id);
  applyLang();
  for (const fn of listeners) fn();
}

applyLang();
