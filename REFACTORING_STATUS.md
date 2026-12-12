# 🔄 حالة إعادة الهيكلة — تقسيم `game.js` إلى Modules

> ملف حالة لإعادة هيكلة الكود — يُقرأ في أي محادثة جديدة لمواصلة العمل.
> آخر تحديث: 2026-12-12 — ✅ **إعادة الهيكلة مكتملة بالكامل** (التاسكات 1-6 كلها منجزة)

---

## 🎯 الهدف

تقسيم الملف الواحد `game.js` (~45KB) إلى modules صغيرة في مجلد `src/`
عشان قراءة وتعديل الكود يبقى أسرع وأبسط — **بدون build tools** (ES modules
مباشرة من المتصفح عبر importmap لـ Three.js).

---

## ✅ ما تم إنجازه

### 1. إنشاء 16 module في `src/`
| الملف | الوظيفة |
|-------|---------|
| `src/config.js` | الإعدادات والثوابت (حارات، سرعات، ألوان...) |
| `src/state.js` | حالة اللعبة المشتركة |
| `src/road.js` | بناء الطريق + المنحنيات |
| `src/scene.js` | المشهد (سماء، جبال، نجوم، نيون) |
| `src/daynight.js` | دورة ليل/نهار (`dayFactor`) |
| `src/car.js` | بناء السيارات (buildCar) |
| `src/player.js` | سيارة اللاعب |
| `src/enemies.js` | الأعداء + spawn/recycle |
| `src/collectibles.js` | الصواعق والعملات |
| `src/obstacles.js` | المخارط وبقع الزيت |
| `src/collisions.js` | التصادم + near-miss + زيت |
| `src/input.js` | كيبورد + لمس + key repeat |
| `src/hud.js` | تحديث الـ HUD |
| `src/ui.js` | شاشات البداية/النهاية/الإيقاف المؤقت |
| `src/camera.js` | كاميرا المتابعة + الاهتزاز |
| `src/main.js` | نقطة الدخول + game loop |

### 2. تحديث `index.html`
- بقى بيحمّل `src/main.js` كـ `type="module"` مع importmap لـ Three.js (CDN 0.160.0)

---

## ✅ تم إصلاح `src/main.js` (2026-12-11)

المشاكل الـ 8 اللي كانت موجودة اتحلت كلها:

1. ✅ الـ imports بقت صحيحة: `updateRoad(move, dt)` و`updateScenery(dt)` من `road.js` (كانوا موجودين فعلًا)، و`updatePlayer` من `player.js` (كان موجودًا)
2. ✅ `THREE` بقى مستورد صح في main.js (`import * as THREE from 'three'`) و`new THREE.Clock()` شغال
3. ✅ `ui.js` اتستورد (بيسجل startBtn/restartBtn/pause/mute listeners تلقائيًا) و`gameOver` مستورد منه
4. ✅ `collisions.js` بقى مستخدم: `checkCollisions/checkCollectibles/checkNearMiss/checkOilSlicks` — اتشالت النسخة المكررة الناقصة
5. ✅ `camera.js` بقى مستخدم: `updateCamera()` + `updateCrashShake(dt)`
6. ✅ Spawning اتضاف: `handleSpawning(dt)` بيستدعي `spawnEnemy/spawnObstacle/spawnCollectible` بنفس الـ intervals الأصلية من `game.js`، و`updateNitro(dt)` بيتستدعي أول كل frame
7. ✅ الـ state fields اتظبطت: مفيش `playerX/playerZ/enemies/...` — التصادم شغال من `collisions.js` اللي بيقرأ من `player.position` والـ arrays المستقلة
8. ✅ الـ signatures متطابقة: `updateEnemies(move, dt)` (بيرجع true لما عدّي عربية → score +10 وcarsPassed++ وSound.passCar)، `updateObstacles(move)`، `updateCollectibles(move, dt)`، `updateHud(nitroMul)`

كمان: `updatePlayer` بقى void (شال الـ return بتاع nitroMul) — الـ nitro بيتحسب في main.js قبل استدعائه.

**الـ game loop الجديد**: `elapsed → updateNitro → updatePlayer → updateRoad(move) → spawning → enemies/obstacles/collectibles → score/topSpeed → level system → updateHud + engine sound → updateDayNight → collisions → camera → render`. في وضع الـ idle (menu/game-over): `updateScenery + updateDayNight + updateCrashShake`.

**تم التحقق**: كل ملفات `src/` عدّت من `node --check`، وكل الـ named imports متحققة مقابل الـ exports الفعلية.

---

## ✅ اختبار المتصفح الكامل (2026-12-12) — التاسك 4

**الخطأ الوحيد اللي ظهر**: `src/main.js` سطر 19 كان `new THREE.Clock()` من غير استيراد THREE → `ReferenceError: THREE is not defined` والمشهد ماكانش بيترسم. **الإصلاح**: إضافة `import * as THREE from 'three'` أول الملف.

**النتيجة بعد الإصلاح — كل شيء شغال:**

| الاختبار | النتيجة |
|---------|---------|
| القائمة (menu) + المشهد الخلفي | ✅ يظهر ويترسم |
| ابدأ اللعب / العب مرة أخرى | ✅ الجولة تبدأ وتعيد الضبط (نقاط/وقت/مستوى) |
| Spawning (أعداء + collectibles) | ✅ سيارات وأعداء يظهرون على الطريق |
| التصادم → Game over | ✅ شاشة النهاية + الإحصائيات (سيارات معدية، مسافة، أعلى سرعة) |
| Near-miss | ✅ العدّاد بيزيد (+15 نقطة) |
| Nitro (Space) | ✅ السرعة 204→306، الشريط 100%→47% ثم regen |
| تغيير الحارات (أسهم) | ✅ السيارة بتنتقل بين الحارات |
| ليل ثابت / نهار ثابت | ✅ سماء زرقاء نهارًا، مشهد ليلي ليلًا، الاختيار محفوظ في localStorage |
| الإيقاف المؤقت (P + زر ⏸️) | ✅ overlay يظهر والوقت والنقاط بيتجمدوا |
| الاستكمال (Esc + زر الاستئناف) | ✅ اللعبة تكمل من نفس النقطة |
| حفظ أفضل نتيجة/وقت | ✅ `nightRacerBest` و`nightRacerBestTime` بيتحدثوا |

## ✅ الحسم (2026-12-12) — تاسكات 5 و6

- **تاسك 5**: `game.js` القديم (~45KB) اتحذف بعد التأكد إن مفيش أي مرجع له (grep — `index.html` بيحمّل `src/main.js` بس). بعد الحذف: إعادة تشغيل السيرفر والتحقق إن القائمة والجولة شغالين بالكامل من `src/` modules.
- **تاسك 6**: `PROGRESS.md` اتحدث (جدول الملفات، سجل الجلسات، قرار التقسيم، ربط الـ WebSocket بـ `src/`) + `.github/copilot-instructions.md` اتحدث كمان.

**🎉 إعادة الهيكلة انتهت — اللعبة شغالة بالكامل من `src/` modules بدون `game.js`.**

---

## 📋 التاسكات الباقية (بالترتيب)

| # | التاسك | الحالة | الوصف |
|---|--------|--------|-------|
| 1 | **إصلاح `src/main.js`** | ✅ تم | إعادة كتابة الـ wiring: كل الموديولات الصح، game loop كامل، `gameOver()` من ui.js — تم التحقق بـ node --check + فحص الـ imports |
| 2 | **إكمال `src/player.js`** | ✅ تم (موجود مسبقًا) | `updatePlayer(dt)` كانت موجودة وشغالة (steering spring + حارات + عجلات + زيت) — بس اتعدلت ترجع void بدل nitroMul |
| 3 | **إكمال `src/road.js`** | ✅ تم (موجود مسبقًا) | `updateRoad(move, dt)` و`updateScenery(dt)` موجودتين وشغالتين (تحقق بالاختبار في المتصفح) |
| 4 | **اختبار اللعبة** | ✅ تم (2026-12-12) | اختبار متصفح كامل عبر `serve-node.bat`: القائمة، السباق، spawning، تصادم، near-miss، nitro، ليل/نهار، إيقاف مؤقت (P/Esc/زر ⏸️)، Game over + الإحصائيات. **أُصلح خطأ واحد**: `src/main.js` كان بيستخدم `THREE.Clock` من غير `import * as THREE from 'three'` → `ReferenceError: THREE is not defined` عند التحميل |
| 5 | **حذف `game.js` القديم** | ✅ تم (2026-12-12) | اتأكد إن مفيش حاجة بتستخدمه (`index.html` بيحمّل `src/main.js` بس) ثم حذف، وأعيد تشغيل السيرفر والتحقق إن اللعبة شغالة بالكامل |
| 6 | **تحديث `PROGRESS.md`** | ✅ تم (2026-12-12) | تسجيل جلسة إعادة الهيكلة + تحديث جدول الملفات + قرار التقسيم + `.github/copilot-instructions.md` |

---

## 📌 ملاحظات مهمة

- **`game.js` القديم هو المرجع** للمنفط (المنطق الكامل الشغّال) — النقل منه مش إعادة كتابة
- `sound.js` فضل في الجذر (بيستورد من `../sound.js`) — مقبول
- مفيش build tools — ES modules مباشرة من المتصفح عبر importmap
- `index.html` حاليًا بيحمّل `src/main.js` — لو عايز اللعبة تشتغل فورًا قبل إصلاح الـ wiring، ممكن مؤقتًا يرجّع يحمّل `game.js` القديم
- `PROGRESS.md` في جذر المشروع = الذاكرة الدائمة للعبة (يُقرأ ويُحدَّث مع كل جلسة)

---

## 🚀 أوامر التشغيل

```bat
:: تشغيل السيرفر (بورت 8000)
serve-node.bat
:: ثم افتح المتصفح على http://localhost:8000
```