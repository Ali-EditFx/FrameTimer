/** قراءة الورق بالنموذج المحلي الذي يرى الصور: دون إنترنت ودون حساب. */
import { PAPER_SCHEMA, paperRequest, paperSystem, sanitizePaper, type PaperMode } from '@/data/paperPrompt';
import { ft } from '@/lib/bridge';
import type { PaperReadResult } from '@/types/app';

const TIMEOUT_MS = 240_000;

/** null = لا يوجد نموذج يرى الصور، أو لم ينجح: يكمل المستدعي بقارئ ويندوز */
export async function readLocal(base64: string, glossary: string, mode: PaperMode): Promise<PaperReadResult | null> {
  if (!ft || !(await ft.ai.status()).vision) return null;
  const started = await ft.ai.start();
  const url = started.data?.url;
  if (!url) return null;
  try {
    const res = await fetch(`${url}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        messages: [
          { role: 'system', content: paperSystem(mode) },
          { role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } }, { type: 'text', text: paperRequest(mode, glossary) }] },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'paper', strict: true, schema: PAPER_SCHEMA } },
        temperature: 0,
        max_tokens: 3000,
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return sanitizePaper(JSON.parse(data.choices?.[0]?.message?.content ?? 'null'));
  } catch {
    return null;
  }
}
