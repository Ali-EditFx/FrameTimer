# فريم تايمر · FrameTimer

مؤقّت تركيز ومهام وجوائز لصنّاع المحتوى والممنتجين والفريلانسرز والطلاب، مع مساعد ذكي يعمل على جهازك دون إنترنت.
A focus timer, task list and reward system for video editors, freelancers and students, with an offline AI assistant.

**صنعه علي فارس · Made by Ali Faris**، بمساعدة الذكاء الاصطناعي (Claude).

## التحميل والتثبيت · Download

1. افتح صفحة **[Releases](../../releases/latest)**.
2. نزّل الملف `FrameTimer-Setup-x.y.z.exe`.
3. شغّله واضغط «التالي» حتى ينتهي التثبيت. ستجد البرنامج على سطح المكتب وفي قائمة ابدأ.

> ويندوز قد يعرض تحذير «Windows protected your PC» لأن الملف غير موقّع رقمياً. اضغط **More info** ثم **Run anyway**.

1. Open **[Releases](../../releases/latest)**.
2. Download `FrameTimer-Setup-x.y.z.exe`.
3. Run it and click Next until it finishes. If SmartScreen warns you, click **More info → Run anyway** (the installer is not code-signed).

المتطلبات: ويندوز 10 أو 11 (64-bit). · Requires Windows 10/11 x64.

## المميزات · Features

- مؤقّت بومودورو مع قفل تركيز يغلق الألعاب والمواقع المشتّتة.
- مشاريع ومهام ومراحل مونتاج، وتوقّع موعد التسليم، وتقارير.
- نقاط وجوائز تختارها بنفسك، وأكثر من 100 إنجاز.
- خطة اليوم: اكتب أو تحدّث بكل ما في ذهنك، والمساعد يرتّبه.
- ملفك الشخصي: الوزن والطول والسعرات وهدف الوزن، وتذكير شرب الماء، والعادات.
- قسم ديني اختياري للمسلمين: مواقيت الصلاة، القرآن قراءة واستماعاً، الأذكار والتسبيح.
- ربط الهاتف على نفس شبكة الواي فاي.
- ألبوم «قبل وبعد» لكل مشروع.

## المساعد · Assistant

لا يُنزَّل مع البرنامج. من صفحة المساعد تختار واحداً من ثلاثة (كلها أقل من 5 GB):

| | الحجم | يناسب |
|---|---|---|
| خفيف | ~2.7 GB | أغلب الأجهزة (8 GB رام) |
| متوسط | ~4.6 GB | كرت شاشة 6 GB فأكثر |
| قوي | ~4.7 GB | كرت شاشة 8 GB فأكثر |

## البناء من الكود · Build from source

```powershell
npm ci
npm run dev
```

ملف التثبيت: `npm run dist` (يحتاج `build/pack/ai/bin` وفيه llama-server، و`build/pack/companion_hub` من `companion_hub/build_exe.py`).

## الخصوصية · Privacy

بياناتك تبقى على جهازك. الشيء الوحيد الذي قد يُرسل هو بلاغ عطل دون أي معلومة شخصية، ويمكنك إيقافه. التفاصيل: [PRIVACY.md](PRIVACY.md).

## الترخيص · License

© 2026 Ali Faris (علي فارس). كل الحقوق محفوظة. الكود معروض للقراءة والاستخدام الشخصي فقط، ويُمنع إعادة نشره أو بيعه أو نشره باسم آخر دون إذن مكتوب.

Source-available, all rights reserved — personal use only. See [LICENSE](LICENSE).
