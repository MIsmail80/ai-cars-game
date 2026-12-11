# 🔄 حالة إعادة الهيكلة — تقسيم `game.js` إلى Modules

> ملف حالة لإعادة هيكلة الكود — يُقرأ في أي محادثة جديدة لمواصلة العمل.
> آخر تحديث: 2026-12-11 (تم إصلاح `src/main.js` — التاسك 1 مكتمل)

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

**تم التحقق**: كل ملفات `src/` عدّت من `node --check`، وكل الـ named imports متحققة مقابل الـ exports الفعلية. **فاضل اختبار متصفح فعلي (التاسك 4).**

---

## 📋 التاسكات الباقية (بالترتيب)

| # | التاسك | الحالة | الوصف |
|---|--------|--------|-------|
| 1 | **إصلاح `src/main.js`** | ✅ تم | إعادة كتابة الـ wiring: كل الموديولات الصح، game loop كامل، `gameOver()` من ui.js — تم التحقق بـ node --check + فحص الـ imports |
| 2 | **إكمال `src/player.js`** | ✅ تم (موجود مسبقًا) | `updatePlayer(dt)` كانت موجودة وشغالة (steering spring + حارات + عجلات + زيت) — بس اتعدلت ترجع void بدل nitroMul |
| 3 | **إكمال `src/road.js`** | 🔴 لم يبدأ | إضافة `updateRoad(move)` و`updateScenery(dt)`: تحريك المسافة + المنحنيات + تحديث الـ geometry + الأعمدة — منقولة من `game.js` |
| 4 | **اختبار اللعبة** | 🔴 لم يبدأ | تشغيل `serve-node.bat` واختبار كامل في المتصفح: القائمة، السباق (spawning/تصادم/near-miss/nitro/ليل-نهار)، الإيقاف المؤقت، Game over + الإحصائيات |
| 5 | **حذف `game.js` القديم** | 🔴 لم يبدأ | بعد التأكد إن مفيش حاجة بتستخدمه |
| 6 | **تحديث `PROGRESS.md`** | 🔴 لم يبدأ | تسجيل جلسة إعادة الهيكلة + تحديث جدول الملفات |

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