# الخصوصية · Privacy

**بالعربية**

- بياناتك (المهام، والوقت، والمال، والصحة، والصلاة، والصور، والدفتر، ومحادثات المساعد) تبقى على جهازك، في المجلد `%APPDATA%\FrameTimer`.
- لا حساب ولا إعلانات. يعمل المساعد على جهازك دون إنترنت، وربط الهاتف يمر عبر شبكة منزلك فقط.

ما قد يخرج من جهازك:

| ماذا | متى | كيف توقفه |
|---|---|---|
| **عدّاد الاستخدام المجهول:** رقم عشوائي ورقم الإصدار | مرة في اليوم، وهو مفعّل افتراضياً | الإعدادات ← حول |
| **لوحة المتصدّرين:** الاسم والدولة والنقاط، والصورة إن لم تُخفِها | إذا انضممت إليها بنفسك فقط | غادر اللوحة فيُطلب حذف بياناتك من الخادم |
| **قراءة الورقة بواسطة Claude:** صورة الورقة، وما صحّحته من أوراق سابقة | إذا اخترت Claude للقراءة فقط، وتُرسل إلى Anthropic عبر حسابك | اختر القراءة على جهازك |
| **البحث عن مدينة:** اسم المدينة الذي تكتبه، إلى open-meteo.com | عند البحث | — |
| **التلاوة ونص الآيات:** من mp3quran.net و alquran.cloud | عند طلبها | — |
| **نموذج الذكاء:** يُنزَّل من Hugging Face | مرة واحدة عند اختياره | — |
| **فحص التحديثات:** يسأل GitHub عن آخر إصدار | عند الفحص | — |

بلاغات الأعطال تُحفظ في مجلد `crashes` على جهازك، وهذا الإصدار لا يرسلها تلقائياً.

**English**

- Your data (tasks, time, money, health, prayer, pictures, notebook, assistant chats) stays on your PC, in `%APPDATA%\FrameTimer`.
- No account and no ads. The assistant runs offline on your PC, and the phone link only uses your own Wi‑Fi.

What can leave your PC:

| What | When | How to stop it |
|---|---|---|
| **Anonymous usage counter:** a random number and the app version | Once a day; on by default | Settings → About |
| **Leaderboard:** name, country, score, and your picture unless you hide it | Only if you join | Leave the board; the app asks the server to delete your entry |
| **Reading a paper with Claude:** the page picture and your earlier corrected pages | Only if you choose Claude; sent to Anthropic through your own account | Choose on-device reading |
| **City search:** the city name you type, to open-meteo.com | When you search | — |
| **Recitation and verse text:** from mp3quran.net and alquran.cloud | When you ask for it | — |
| **AI model:** downloaded from Hugging Face | Once, when you choose it | — |
| **Update check:** asks GitHub for the latest version | On each check | — |

Crash reports are saved in the `crashes` folder on your PC. This version does not send them automatically.
