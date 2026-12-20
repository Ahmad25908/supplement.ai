// One small function to call an AI model and get JSON back.
// DeepSeek and OpenAI both speak the same "chat completions" API, so one function serves both.
// Every call is logged in the ai_usage table (tokens + estimated cost) so we always know what a claim cost.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

type Provider = "deepseek" | "openai";

const PROVIDERS: Record<Provider, { url: string; keyEnv: string }> = {
  deepseek: { url: "https://api.deepseek.com/chat/completions", keyEnv: "DEEPSEEK_API_KEY" },
  openai: { url: "https://api.openai.com/v1/chat/completions", keyEnv: "OPENAI_API_KEY" },
};

// USD per 1 million tokens [input, output]. ESTIMATES: check the provider's pricing page and update.
const PRICE_PER_M: Record<string, [number, number]> = {
  "deepseek-chat": [0.27, 1.1],
  "gpt-4o-mini": [0.15, 0.6],
};

export type JsonCallArgs = {
  admin: SupabaseClient;
  claimId: string;
  step: string;
  provider?: Provider;
  model?: string;
  system: string;
  user: string;
  images?: string[]; // image URLs the model should look at (vision models only)
};

export async function callJson({
  admin,
  claimId,
  step,
  provider = "deepseek",
  model = "deepseek-chat",
  system,
  user,
  images,
}: JsonCallArgs): Promise<unknown> {
  const { url, keyEnv } = PROVIDERS[provider];
  const key = process.env[keyEnv];
  if (!key) throw new Error(`${keyEnv} is missing in .env.local`);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: "json_object" },
      max_tokens: 8000,
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: images?.length
            ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url, detail: "low" } }))]
            : user,
        },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`${provider} error ${res.status}: ${(await res.text()).slice(0, 300)}`);

  const data = await res.json();
  const inTok: number = data.usage?.prompt_tokens ?? 0;
  const outTok: number = data.usage?.completion_tokens ?? 0;
  const [pin, pout] = PRICE_PER_M[model] ?? [0, 0];

  // Log usage even if the JSON turns out to be bad: we paid for the call either way.
  await admin.from("ai_usage").insert({
    claim_id: claimId,
    step,
    provider,
    model,
    input_tokens: inTok,
    output_tokens: outTok,
    cost_usd: (inTok * pin + outTok * pout) / 1_000_000,
  });

  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length") throw new Error("AI answer was cut off (too long). Try a smaller document.");
  const content: string = choice?.message?.content ?? "";
  try {
    return JSON.parse(content);
  } catch {
    throw new Error("AI did not return valid JSON");
  }
}
