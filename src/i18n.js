const messages = {
  language: { ar: "اللغة", en: "Language" },
  score: { ar: "النقاط", en: "Score" },
  speed: { ar: "السرعة", en: "Speed" },
  unit: { ar: "كم/س", en: "km/h" },
  level: { ar: "المستوى", en: "Level" },
  time: { ar: "الوقت", en: "Time" },
  best: { ar: "أفضل نتيجة", en: "Best score" },
  bestTime: { ar: "أفضل وقت", en: "Best time" },
  nearMiss: { ar: "مرور قريب", en: "Near miss" },
  nitro: { ar: "نيترو", en: "Nitro" },
  garage: { ar: "الجراج", en: "Garage" },
  drivers: { ar: "الشخصيات", en: "Drivers" },
  chooseDriver: { ar: "اختر شخصيتك", en: "Choose your driver" },
  confirmDriver: { ar: "تأكيد الاختيار", en: "Confirm" },
  rotateDriver: { ar: "اسحب للدوران ٣٦٠°", en: "Drag to rotate 360°" },
  zoomDriver: { ar: "تكبير أو تصغير الشخصية", en: "Zoom driver in or out" },
  suits: { ar: "بدل السباق", en: "Racing suits" },
  driverAnas: { ar: "أنس", en: "Anas" },
  driverMaryam: { ar: "مريم", en: "Maryam" },
  bolt: { ar: "البرق الأزرق", en: "Blue Bolt" },
  flame: { ar: "اللهب", en: "Blaze" },
  checker: { ar: "علم الفوز", en: "Finish Line" },
  star: { ar: "نجمة الليل", en: "Night Star" },
  wave: { ar: "الموجة", en: "Aqua Wave" },
  wings: { ar: "أجنحة ذهبية", en: "Gold Wings" },
  choose: { ar: "اختر مركبتك", en: "Choose your vehicle" },
  track: { ar: "المضمار", en: "Track" },
  highway: { ar: "طريق النيون", en: "Neon Highway" },
  maryam: { ar: "تراك مريم 🚀 صاروخ الحلوى", en: "Maryam Track 🚀 Candy Rocket" },
  anas: { ar: "تراك أنس 🧩 كنز المكعبات", en: "Anas Track 🧩 Block Treasure" },
  anasHelp: { ar: "في تراك أنس، اجمع حروف ANAS عشان تكسب ٥ عملات. اتبع الأسهم الخضراء للتسريع وابعد عن الحارة اللي عليها علامة تعجب قبل ما توصل الكرة.", en: "On Anas Track, spell ANAS to earn 5 coins. Follow the green arrows for speed and avoid the lane marked ! before the ball rolls in." },
  letter: { ar: "حرف جديد · ‎+75", en: "Letter · +75" },
  treasure: { ar: "كنز أنس · ‎+300 و٥ عملات", en: "Treasure · +300 and 5 coins" },
  boost: { ar: "تسريع وشحن النيترو", en: "Speed and nitro boost" },
  ballHit: { ar: "خبطة كرة · ‎−{damage}", en: "Ball hit · −{damage}" },
  ballHint: { ar: "تفادى الكرة", en: "Dodge ball" },
  letterHint: { ar: "اجمع الحرف", en: "Get letter" },
  boostHint: { ar: "تسريع", en: "Speed up" },
  treasures: { ar: "كنوز أنس", en: "Treasures" },
  start: { ar: "ابدأ السباق", en: "Start race" },
  settings: { ar: "إعدادات السباق", en: "Race settings" },
  night: { ar: "ليل", en: "Night" },
  day: { ar: "نهار", en: "Day" },
  cycle: { ar: "ليل ونهار", en: "Day & night" },
  region: { ar: "منطقة البداية", en: "Starting area" },
  gpu: { ar: "كارت الشاشة", en: "Graphics processor" },
  autoQuality: { ar: "تلقائية", en: "Auto" },
  quality: { ar: "الجودة", en: "Quality" },
  low: { ar: "منخفضة", en: "Low" },
  medium: { ar: "متوسطة", en: "Medium" },
  high: { ar: "عالية", en: "High" },
  how: { ar: "طريقة اللعب", en: "How to play" },
  steerHelp: { ar: "اضغط سهم اليمين أو الشمال أو A وD، أو المس جانب الطريق لتغيير حارة واحدة. اضغط مطولًا للوصول لآخر حارة.", en: "Tap the left or right arrow, A or D, or either side of the road to move one lane. Hold to reach the outer lane." },
  keysHelp: { ar: "استخدم ↑ و↓ أو W وS للسرعة والفرامل، وSpace للنيترو، وC للكاميرا، وP للإيقاف.", en: "Use ↑ and ↓ or W and S to accelerate and brake. Press Space for nitro, C for the camera and P to pause." },
  comboHelp: { ar: "تخطَّ السيارات عن قرب خلال ٥ ثوانٍ لمضاعفة النقاط.", en: "Chain close passes within 5 seconds to multiply your points." },
  credit: { ar: "سيارة Toyota AE86 من تصميم", en: "Toyota AE86 by" },
  license: { ar: "(رخصة CC-BY 3.0)", en: "(CC-BY 3.0 license)" },
  challenge: { ar: "تخطَّ ٥ سيارات في جولة واحدة لتكسب ٥ عملات.", en: "Pass 5 cars in one race to earn 5 coins." },
  gameOver: { ar: "انتهت اللعبة", en: "Game over" },
  yourScore: { ar: "نتيجتك", en: "Your score" },
  cars: { ar: "سيارات مُتجاوزة", en: "Cars passed" },
  distance: { ar: "المسافة (م)", en: "Distance (m)" },
  topSpeed: { ar: "أعلى سرعة (كم/س)", en: "Top speed (km/h)" },
  record: { ar: "🏆 رقم قياسي جديد!", en: "🏆 New record!" },
  menu: { ar: "القائمة", en: "Menu" },
  restart: { ar: "العب مرة أخرى", en: "Race again" },
  paused: { ar: "⏸️ إيقاف مؤقت", en: "⏸️ Paused" },
  break: { ar: "اللعبة متوقفة — خد نفس وارجع للسباق!", en: "Take a breather. The race will be here when you’re ready." },
  resume: { ar: "▶️ استكمال اللعب", en: "▶️ Resume" },
  resumeHint: { ar: "أو اضغط P / Esc للمتابعة", en: "Or press P or Esc to resume" },
  camera: { ar: "كاميرا", en: "Camera" },
  gameMenu: { ar: "قائمة اللعبة", en: "Game menu" },
  options: { ar: "الإعدادات وطريقة اللعب", en: "Settings and controls" },
  balance: { ar: "رصيد العملات", en: "Coin balance" },
  selection: { ar: "اختيار المركبة", en: "Vehicle selection" },
  previous: { ar: "المركبة السابقة", en: "Previous vehicle" },
  next: { ar: "المركبة التالية", en: "Next vehicle" },
  close: { ar: "إغلاق", en: "Close" },
  originalPaint: { ar: "استعادة اللون الأصلي", en: "Restore original color" },
  cyan: { ar: "سماوي", en: "Cyan" },
  red: { ar: "أحمر", en: "Red" },
  orange: { ar: "برتقالي", en: "Orange" },
  purple: { ar: "بنفسجي", en: "Purple" },
  green: { ar: "أخضر", en: "Green" },
  pink: { ar: "وردي", en: "Pink" },
  yellow: { ar: "أصفر", en: "Yellow" },
  white: { ar: "أبيض", en: "White" },
  collisionHelp: { ar: "كل خبطة بتقلّل صحة المركبة وسرعتها وبتأثر على التوجيه حسب قوتها. خد علامة + الخضرا عشان ترجع لحد ٢٥ نقطة صحة. الجولة بتنتهي لما الصحة توصل للصفر.", en: "Hits damage your vehicle, slow you down and affect steering. Harder hits do more damage. Collect green + signs to restore up to 25 health. The race ends at zero health." },
  pause: { ar: "إيقاف مؤقت (P)", en: "Pause (P)" },
  mute: { ar: "كتم الصوت", en: "Mute" },
  unmute: { ar: "تشغيل الصوت", en: "Unmute" },
  gloss: { ar: "الطلاء لامع", en: "Glossy paint" },
  matte: { ar: "الطلاء مطفي", en: "Matte paint" },
  neon: { ar: "مدينة النيون", en: "Neon City" },
  coast: { ar: "طريق الساحل", en: "Coastal Highway" },
  tunnel: { ar: "نفق الضوء", en: "Light Tunnel" },
  mountain: { ar: "الممر الجبلي", en: "Mountain Pass" },
  downtown: { ar: "وسط المدينة", en: "Downtown" },
  engine: { ar: "المحرك", en: "Engine" },
  brakes: { ar: "الفرامل", en: "Brakes" },
  steering: { ar: "التوجيه", en: "Steering" },
  wallet: { ar: "رصيد العملات · {coins}", en: "Coin balance · {coins}" },
  cost: { ar: "{coins} عملات", en: "{coins} coins" },
  buy: {
    ar: ({ coins }) => 'شراء مقابل ' + coins + (coins >= 3 && coins <= 10 ? ' عملات' : ' عملة'),
    en: "Buy for {coins} coins"
  },
  loading: { ar: "جارٍ تحميل المركبة…", en: "Loading vehicle…" },
  fallback: { ar: "تعذّر تحميل المركبة، هتلعب بالسيارة البديلة.", en: "Couldn’t load this vehicle. You’ll race with a substitute." },
  failed: { ar: "تعذّر تحميل المركبة", en: "Couldn’t load this vehicle" },
  missing: { ar: "العملات المطلوبة لإتمام الشراء · {coins}", en: "You need {coins} more coins" },
  oneMissing: { ar: "تحتاج إلى عملة إضافية", en: "You need 1 more coin" },
  completed: { ar: "اكتمل التحدي · +٥ عملات", en: "Challenge complete · +5 coins" },
  combo: { ar: "مرور قريب ×{combo}  +{points}", en: "Near miss ×{combo}  +{points}" },
  health: { ar: "الصحة", en: "Health" },
  damaged: { ar: "صحة المركبة وصلت للصفر", en: "Your vehicle ran out of health" },
  repaired: { ar: "إصلاح · ‎+{restored}", en: "Repair · +{restored}" },
  fullHealth: { ar: "الصحة كاملة", en: "Full health" },
  rearHit: { ar: "خبطة في العربية اللي قدامك · ‎−{damage}", en: "Rear-end collision · −{damage}" },
  hitFromBehind: { ar: "خبطة من ورا · ‎−{damage}", en: "Hit from behind · −{damage}" },
  sideHit: { ar: "احتكاك جانبي · ‎−{damage}", en: "Sideswipe · −{damage}" },
  coneHit: { ar: "اصطدام بمخروط · ‎−{damage}", en: "Cone hit · −{damage}" },
};

const picker = document.getElementById('language');
const listeners = new Set();
let language;

export function t(key, values = {}) {
  const message = messages[key][language];
  if (typeof message === 'function') return message(values);
  return message.replace(/{(\w+)}/g, (_, name) => values[name]);
}

export function onLanguageChange(listener) {
  listeners.add(listener);
}

function applyLanguage(code) {
  language = code === 'en' ? 'en' : 'ar';
  picker.value = language;
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-title]')) el.title = t(el.dataset.title);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
  for (const listener of listeners) listener();
}

picker.addEventListener('change', () => {
  applyLanguage(picker.value);
  localStorage.setItem('nrLanguage', language);
});
applyLanguage(localStorage.getItem('nrLanguage'));
