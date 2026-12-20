# بلاغات الأعطال (Cloudflare Worker مجاني)

1. سوّي حساب Cloudflare وثبّت wrangler: `npm i -g wrangler` ثم `wrangler login`.
2. بـ GitHub سوّي fine-grained token للمستودع بس، صلاحية Issues: Read and write.
3. من هالمجلد:
   ```
   wrangler secret put GITHUB_TOKEN
   wrangler deploy
   ```
4. حط الرابط اللي يطلع (مثل `https://frametimer-crash.<you>.workers.dev`) بـ `CRASH_ENDPOINT` داخل `src/data/project.ts` وابني النسخة.

كل عطل يصير issue عليه label `crash`. نفس العطل يزيد تعليق بدل issue جديد.
