// ============================================================
//  i18n — UI languages
//  To add a language: add one entry to LANGS with the same keys.
//  Static texts in index.html are tagged with data-i18n (text),
//  data-i18n-html (trusted markup) or data-i18n-title (tooltip + aria-label).
// ============================================================

const LANGS = {
  en: {
    label: 'English',
    dir: 'ltr',
    text: {
      level: 'Level', best: 'Best', unit: 'km/h', nitro: 'Nitro', health: 'Car health',
      mute: 'Mute (M)', pause: 'Pause (P)',
      home: 'Main menu', play: 'Play', loading: 'Loading', drivers: 'Drivers', tracks: 'Tracks',
      chooseMode: 'Choose how to play', mode_solo: 'Single Player', mode_local: '2 Players', mode_online: 'Online',
      modeInfo_solo: 'One endless run. Beat your best score',
      modeInfo_local: 'Same device, split screen. First to the finish line wins',
      modeInfo_online: 'Race up to 3 friends from anywhere with a room code',
      player1: 'Player 1', player2: 'Player 2', playerN: 'P{n}', keys1: 'W A S D + Space', keys2: 'Arrows + Enter', controller: 'Controller', touchSide: 'Tap your side of the screen',
      findRace: 'Find a race', yourName: 'Your name', createRoom: 'Create a room', haveCode: 'Got a code from a friend?', join: 'Join',
      roomCodeIs: 'Room code: give it to your friends', copyLink: 'Copy link', copied: 'Copied', track: 'Track', host: 'Host', startRace: 'Start race',
      connecting: 'Connecting…', offline: 'Could not reach the game server. Try again in a moment.', noRoom: 'There is no room with this code. Check it and try again.',
      roomFull: 'This room is full.', waitPlayers: 'Waiting for a friend to join…', waitHost: 'Waiting for the host to start…', stillRacing: 'The last race is still running…',
      wins: '{name} wins!', youWin: 'YOU WIN!', finished: 'FINISH!', onTrack: 'Racing…', left: 'Left',
      loadFailed: 'The game could not load. Check your internet connection and try again.', retry: 'Try again',
      prevCar: 'Previous car', nextCar: 'Next car',
      track_neon: 'Neon Highway', track_anas: 'Anas Track', track_maryam: 'Maryam Track',
      trackInfo_neon: 'City lights and sweeping bends', trackInfo_anas: 'Toy tiles, a steep hill and a bridge', trackInfo_maryam: 'Giant loops, boosters and a big jump',
      cyan: 'Cyan', red: 'Red', orange: 'Orange', purple: 'Purple',
      green: 'Green', pink: 'Pink', yellow: 'Yellow', white: 'White', blue: 'Blue', gold: 'Gold', black: 'Black', fireRed: 'Fire red',
      glossy: 'Glossy paint', matte: 'Matte paint',
      bestScore: 'Best score', longestRun: 'Longest run',
      modelBy: 'Model by',
      outfit: 'Outfit', done: 'Done', back: 'Back',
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
      helpTwo: '2 players: <kbd>W A S D</kbd> + <kbd>Space</kbd> against the arrows + <kbd>Enter</kbd>',
      helpPad: 'Controller: stick to steer, triggers for gas and brake, <kbd>A</kbd> for nitro',
      helpTouch: 'On mobile: arrows to steer, pedals for gas, brake and nitro. Two other ways to play are under Touch controls',
      touchControls: 'Touch controls', touch_pedals: 'Pedals', touch_auto: 'Auto gas', touch_swipe: 'Swipe',
      touchInfo_pedals: 'Arrows to steer, and pedals for gas, brake and nitro. With 2 players the gas is automatic.',
      touchInfo_auto: 'The car accelerates by itself. You steer, brake and use nitro.',
      touchInfo_swipe: 'No buttons. Swipe sideways to change lanes, swipe up and hold for nitro, down and hold to brake.',
      touchSwap: 'Left-handed: swap sides', swipeHint: '↔ lanes · hold ↑ nitro · hold ↓ brake', gas: 'Gas', brake: 'Brake',
      helpCombo: 'Lightning and near misses raise the multiplier up to ×5',
      helpHealth: 'Every hit slows you down and costs health, harder hits cost more. At zero the run ends',
      helpRepair: 'The green + repairs your car, oil makes you slide',
      runOver: 'Run over', newBest: '🏆 New record!',
      time: 'Time', distance: 'Distance (m)', topSpeed: 'Top speed',
      carsPassed: 'Cars passed', nearMisses: 'Near misses', bestCombo: 'Best combo',
      playAgain: 'Play again',
      paused: 'Paused', resume: 'Resume',
      pauseHint: 'or press <kbd>P</kbd> / <kbd>Esc</kbd>',
      go: 'GO!', levelUp: 'Level {n}', nearMiss: 'Near miss! +{n}',
    },
  },
  ar: {
    label: 'العربية',
    dir: 'rtl',
    text: {
      level: 'المستوى', best: 'الأفضل', unit: 'كم/س', nitro: 'نيترو', health: 'صحة السيارة',
      mute: 'كتم الصوت (M)', pause: 'إيقاف مؤقت (P)',
      home: 'القائمة الرئيسية', play: 'العب', loading: 'تحميل', drivers: 'المتسابقين', tracks: 'التراكات',
      chooseMode: 'اختار طريقة اللعب', mode_solo: 'لاعب واحد', mode_local: 'لاعبين', mode_online: 'أونلاين',
      modeInfo_solo: 'جولة من غير نهاية، اكسر رقمك القياسي',
      modeInfo_local: 'على نفس الجهاز بشاشة مقسومة، واللي يوصل الأول يكسب',
      modeInfo_online: 'سابق لحد 3 أصحاب من أي مكان بكود الغرفة',
      player1: 'لاعب 1', player2: 'لاعب 2', playerN: 'لاعب {n}', keys1: 'W A S D + Space', keys2: 'الأسهم + Enter', controller: 'دراع تحكم', touchSide: 'المس ناحيتك من الشاشة',
      findRace: 'ابدأ سباق', yourName: 'اسمك', createRoom: 'اعمل غرفة', haveCode: 'معاك كود من صاحبك؟', join: 'ادخل',
      roomCodeIs: 'كود الغرفة: ابعته لأصحابك', copyLink: 'انسخ اللينك', copied: 'اتنسخ', track: 'التراك', host: 'صاحب الغرفة', startRace: 'ابدأ السباق',
      connecting: 'جاري الاتصال…', offline: 'مش قادرين نوصل لسيرفر اللعبة. جرّب تاني بعد شوية.', noRoom: 'مفيش غرفة بالكود ده. اتأكد منه وجرّب تاني.',
      roomFull: 'الغرفة دي كاملة.', waitPlayers: 'مستنيين حد من أصحابك يدخل…', waitHost: 'مستنيين صاحب الغرفة يبدأ…', stillRacing: 'السباق اللي فات لسه شغال…',
      wins: '{name} كسب!', youWin: 'كسبت!', finished: 'وصلت!', onTrack: 'لسه بيسابق…', left: 'خرج',
      loadFailed: 'اللعبة ما اتحمّلتش. اتأكد من الإنترنت وجرّب تاني.', retry: 'جرّب تاني',
      prevCar: 'السيارة السابقة', nextCar: 'السيارة التالية',
      track_neon: 'طريق النيون', track_anas: 'تراك أنس', track_maryam: 'تراك مريم',
      trackInfo_neon: 'أنوار المدينة ومنحنيات واسعة', trackInfo_anas: 'قطع لعب ومطلع عالي وكوبري', trackInfo_maryam: 'لوبات عملاقة ودفعات سرعة وقفزة كبيرة',
      cyan: 'سماوي', red: 'أحمر', orange: 'برتقالي', purple: 'بنفسجي',
      green: 'أخضر', pink: 'وردي', yellow: 'أصفر', white: 'أبيض', blue: 'أزرق', gold: 'دهبي', black: 'أسود', fireRed: 'أحمر مطافي',
      glossy: 'طلاء لامع', matte: 'طلاء مطفي',
      bestScore: 'أفضل نتيجة', longestRun: 'أطول جولة',
      modelBy: 'الموديل بواسطة',
      outfit: 'اللبس', done: 'تم', back: 'رجوع',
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
      helpTwo: 'لاعبين: <kbd dir="ltr">W A S D</kbd> + <kbd>Space</kbd> ضد الأسهم + <kbd>Enter</kbd>',
      helpPad: 'دراع التحكم: العصاية للتوجيه، والزناد للسرعة والفرامل، و<kbd>A</kbd> للنيترو',
      helpTouch: 'على الموبايل: أسهم للتوجيه، ودواسات للبنزين والفرامل والنيترو. وفيه طريقتين تانيين في «التحكم باللمس»',
      touchControls: 'التحكم باللمس', touch_pedals: 'دواسات', touch_auto: 'بنزين تلقائي', touch_swipe: 'سحب',
      touchInfo_pedals: 'أسهم للتوجيه، ودواسات للبنزين والفرامل والنيترو. مع لاعبين البنزين بيبقى تلقائي.',
      touchInfo_auto: 'السيارة بتزود سرعتها لوحدها، وانت عليك التوجيه والفرامل والنيترو.',
      touchInfo_swipe: 'من غير أزرار. اسحب يمين وشمال لتغيير الحارة، ولفوق مع الاستمرار للنيترو، ولتحت مع الاستمرار للفرامل.',
      touchSwap: 'أشول: بدّل الناحيتين', swipeHint: '↔ الحارات · ↑ نيترو · ↓ فرامل', gas: 'بنزين', brake: 'فرامل',
      helpCombo: 'الصواعق والمرور القريب يرفعوا المضاعف لحد ×5',
      helpHealth: 'كل خبطة تعطلك وتنقص صحة السيارة على قد قوتها، ولو خلصت تنتهي الجولة',
      helpRepair: 'علامة + الخضراء تصلّح السيارة، والزيت يخليك تنزلق',
      runOver: 'انتهت الجولة', newBest: '🏆 رقم قياسي جديد!',
      time: 'الوقت', distance: 'المسافة (م)', topSpeed: 'أعلى سرعة',
      carsPassed: 'سيارات متجاوزة', nearMisses: 'مرور قريب', bestCombo: 'أعلى مضاعف',
      playAgain: 'العب مرة أخرى',
      paused: 'إيقاف مؤقت', resume: 'استكمال اللعب',
      pauseHint: 'أو اضغط <kbd>P</kbd> / <kbd>Esc</kbd>',
      go: 'انطلق!', levelUp: 'المستوى {n}', nearMiss: 'مرور قريب! +{n}',
    },
  },
};

const DEFAULT_LANG = 'en';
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
