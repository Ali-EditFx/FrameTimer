# فريم تايمر · FrameTimer

**مؤقّت تركيز ومدير مهام ومكافآت لمحرّري الفيديو وصنّاع المحتوى والمستقلّين والطلاب، ومعه مساعد ذكي يعمل على جهازك دون إنترنت.**

**A focus timer, task manager and reward system for video editors, creators, freelancers and students, with an AI assistant that runs fully offline on your PC.**

صنعه علي فارس · Made by Ali Faris، بمساعدة الذكاء الاصطناعي (Claude).

<p align="center">
  <img src="docs/screenshots/timer.jpg" alt="المؤقّت · Timer" width="860">
</p>

## لقطات من البرنامج · Screenshots

| | |
|---|---|
| ![المهام · Tasks](docs/screenshots/tasks.jpg)<br>**المهام** — مهام المشروع، وعدد الجلسات لكل مهمة، وموعد الانتهاء المتوقّع.<br>*Tasks — per-project tasks, sessions per task, and a projected finish time.* | ![المساعد · Assistant](docs/screenshots/assistant.jpg)<br>**المساعد** — ذكاء اصطناعي محلي يرتّب مهامك ويتحكّم بالمؤقّت، وكلامك لا يغادر جهازك.<br>*Assistant — a local AI that plans your tasks and drives the timer. Nothing leaves your PC.* |
| ![الجوائز · Rewards](docs/screenshots/rewards.jpg)<br>**الجوائز** — حدّد مكافأتك بنفسك، وكل جلسة تركيز تقرّبك منها.<br>*Rewards — pick your own prize; every focus session gets you closer.* | ![أنت · You](docs/screenshots/you.jpg)<br>**أنت** — الماء والطعام والعادات اليومية في مكان واحد.<br>*You — water, meals and daily habits in one place.* |
| ![دفترك · Notebook](docs/screenshots/notebook.jpg)<br>**دفترك** — دفتر خاص للكتابة والرسم، يبقى على جهازك.<br>*Notebook — a private notebook for writing and sketching, stored on your device.* | |

## التحميل والتثبيت · Download

1. افتح صفحة **[الإصدارات · Releases](../../releases/latest)**.
2. نزّل الملف `FrameTimer-Setup-x.y.z.exe`.
3. شغّله واضغط «التالي» حتى ينتهي التثبيت. ستجد البرنامج على سطح المكتب وفي قائمة «ابدأ».

> قد يعرض ويندوز تحذير «Windows protected your PC» لأن الملف غير موقَّع رقمياً. اضغط **More info** ثم **Run anyway**.

1. Open **[Releases](../../releases/latest)**.
2. Download `FrameTimer-Setup-x.y.z.exe`.
3. Run it and click Next until it finishes. You will find the app on your desktop and in the Start menu.

> If Windows SmartScreen warns you, click **More info → Run anyway** (the installer is not code-signed).

**المتطلبات · Requirements:** ويندوز 10 أو 11 (64-bit) · Windows 10/11 x64.

## المميزات · Features

- **مؤقّت بومودورو** مع قفل تركيز يغلق الألعاب والمواقع المشتّتة.
  *Pomodoro timer with a focus lock that blocks distracting games and sites.*
- **مشاريع ومهام ومراحل مونتاج**، وتوقّع موعد التسليم، وتقارير.
  *Projects, tasks and editing stages, delivery-time forecast, and reports.*
- **نقاط وجوائز** تختارها بنفسك، وأكثر من 100 إنجاز.
  *Points and rewards you choose yourself, plus 100+ achievements.*
- **خطة اليوم:** اكتب ما في ذهنك أو تحدّث به، ويرتّبه المساعد لك.
  *Day plan: type or speak everything on your mind and the assistant organizes it.*
- **ملفك الشخصي:** الوزن والطول والسعرات وهدف الوزن، وتذكير شرب الماء، والعادات.
  *Personal profile: weight, height, calories and weight goal, water reminders, and habits.*
- **دفتر خاص** للكتابة والرسم وإضافة الصور.
  *A private notebook for writing, drawing and adding images.*
- **قسم ديني اختياري** للمسلمين: مواقيت الصلاة، والقرآن قراءةً واستماعاً، والأذكار والتسبيح.
  *Optional faith section for Muslims: prayer times, Quran reading and listening, and daily remembrance.*
- **ربط الهاتف** عبر شبكة الواي فاي نفسها.
  *Phone link over your local Wi‑Fi.*
- **ألبوم «قبل وبعد»** لكل مشروع.
  *A before-and-after album for every project.*
- واجهة بالعربية والإنجليزية. · *Arabic and English interface.*

## المساعد · Assistant

لا يأتي المساعد مع البرنامج؛ تختار من صفحته أحد ثلاثة نماذج (كلها أقل من 5 GB) فيُنزَّل مرة واحدة ثم يعمل دون إنترنت.

*The assistant is not bundled. Pick one of three models (all under 5 GB) from its page; it downloads once and then works offline.*

| النموذج · Model | الحجم · Size | يناسب · Suited for |
|---|---|---|
| خفيف · Light | ~2.7 GB | أغلب الأجهزة (8 GB رام) · most PCs (8 GB RAM) |
| متوسط · Medium | ~4.6 GB | كرت شاشة 6 GB فأكثر · GPU with 6 GB+ |
| قوي · Strong | ~4.7 GB | كرت شاشة 8 GB فأكثر · GPU with 8 GB+ |

## البناء من الكود · Build from source

```powershell
npm ci
npm run dev
```

ملف التثبيت: `npm run dist` (يحتاج `build/pack/ai/bin` وفيه llama-server، و`build/pack/companion_hub` من `companion_hub/build_exe.py`).

*Installer: `npm run dist` (needs `build/pack/ai/bin` containing llama-server, and `build/pack/companion_hub` from `companion_hub/build_exe.py`).*

## الخصوصية · Privacy

بياناتك تبقى على جهازك. الشيء الوحيد الذي قد يُرسَل هو بلاغ عطل لا يحوي أي معلومة شخصية، ويمكنك إيقافه. التفاصيل في [PRIVACY.md](PRIVACY.md).

*Your data stays on your device. The only thing that may be sent is a crash report with no personal information, and you can turn it off. Details: [PRIVACY.md](PRIVACY.md).*

## الترخيص · License

© 2026 علي فارس (Ali Faris). جميع الحقوق محفوظة. الكود متاح للقراءة والاستخدام الشخصي فقط، ويُمنع إعادة نشره أو بيعه أو نشره باسم آخر دون إذن كتابي.

*Source-available, all rights reserved — personal use only. See [LICENSE](LICENSE).*
