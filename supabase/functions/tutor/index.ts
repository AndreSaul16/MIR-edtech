import { createClient } from "@supabase/supabase-js";
import {
  buildSystemPrompt,
  checkDailyLimit,
  type Explanation,
  HttpError,
  isExplanation,
  isQuestion,
  isRecord,
  parseDailyLimit,
  type Question,
  validateInput,
} from "./lib.ts";

type ClientFactory = typeof createClient;
type Dependencies = {
  env?: (name: string) => string | undefined;
  fetch?: typeof fetch;
  createClient?: ClientFactory;
  now?: () => number;
};
type YearContent = { questions: Question[]; explanations: Explanation[] };
const MAX_BODY_BYTES = 192_000; // 20 × 2000 characters, including UTF-8 and JSON overhead.
const CACHE_MS = 5 * 60 * 1000;

async function readInput(request: Request): Promise<unknown> {
  if (
    !request.headers.get("content-type")?.toLowerCase().startsWith(
      "application/json",
    )
  ) {
    throw new HttpError(415, "Usa Content-Type: application/json.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Falta el cuerpo JSON.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new HttpError(413, "La petición es demasiado grande.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, "El cuerpo debe ser JSON válido.");
  }
}

export function createHandler(
  dependencies: Dependencies = {},
): (request: Request) => Promise<Response> {
  const env = dependencies.env ?? ((name: string) => Deno.env.get(name));
  const fetcher = dependencies.fetch ?? fetch;
  const clientFactory = dependencies.createClient ?? createClient;
  const now = dependencies.now ?? Date.now;
  const cache = new Map<
    string,
    { expires: number; value: Promise<YearContent> }
  >();

  function required(name: string): string {
    const value = env(name);
    if (!value) throw new Error(`Falta ${name}.`);
    return value;
  }

  async function loadYear(base: string, year: string): Promise<YearContent> {
    const key = `${base}/${year}`;
    const existing = cache.get(key);
    if (existing && existing.expires > now()) return existing.value;
    const value = (async () => {
      const [questions, explanations] = await Promise.all(
        [`preguntas-${year}.json`, `explicaciones-${year}.json`].map(
          async (file) => {
            const response = await fetcher(`${base}/${file}`, {
              signal: AbortSignal.timeout(10_000),
            });
            if (!response.ok) {
              throw new HttpError(
                503,
                "El contenido oficial no está disponible.",
              );
            }
            return await response.json() as unknown;
          },
        ),
      );
      if (
        !Array.isArray(questions) || !questions.every(isQuestion) ||
        questions.some((q) => !q.id.startsWith(`${year}-`)) ||
        new Set(questions.map((q) => q.id)).size !== questions.length ||
        !Array.isArray(explanations) || !explanations.every(isExplanation) ||
        new Set(explanations.map((e) => e.id)).size !== explanations.length
      ) {
        throw new HttpError(
          503,
          "El contenido publicado no tiene el formato esperado.",
        );
      }
      return { questions, explanations };
    })();
    // Bound memory even if a user requests many nonexistent years.
    if (cache.size >= 10) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: now() + CACHE_MS, value });
    try {
      return await value;
    } catch (error) {
      cache.delete(key); // Do not cache a transient failure.
      throw error;
    }
  }

  return async (request: Request): Promise<Response> => {
    const allowedOrigin = env("TUTOR_ALLOWED_ORIGIN") ?? "*";
    const headers = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
      "Vary": "Origin",
    };
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), {
        status,
        headers: {
          ...headers,
          "Content-Type": "application/json; charset=utf-8",
        },
      });
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") return json(405, { error: "Usa POST." });

    try {
      const authorization = request.headers.get("Authorization");
      if (!authorization || !/^Bearer\s+\S+$/i.test(authorization)) {
        throw new HttpError(401, "Necesitas una sesión válida.");
      }
      const url = required("SUPABASE_URL");
      const userClient = clientFactory(url, required("SUPABASE_ANON_KEY"), {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      // Auth verifies the JWT on the server; never trust decoded claims alone.
      const { data: { user }, error: authError } = await userClient.auth
        .getUser();
      if (authError || !user || user.is_anonymous) {
        throw new HttpError(401, "Necesitas una sesión válida.");
      }
      const allowedEmail = env("TUTOR_ALLOWED_EMAIL");
      if (
        allowedEmail &&
        user.email?.toLowerCase() !== allowedEmail.trim().toLowerCase()
      ) {
        throw new HttpError(403, "Esta cuenta no tiene acceso al tutor.");
      }
      const input = validateInput(await readInput(request));
      const base = required("CONTENT_BASE_URL").replace(/\/+$/, "");
      const parsedBase = new URL(base);
      if (
        !["https:", "http:"].includes(parsedBase.protocol) ||
        parsedBase.search || parsedBase.hash
      ) {
        throw new Error(
          "CONTENT_BASE_URL debe ser una URL HTTP(S) sin consulta ni fragmento.",
        );
      }
      const content = await loadYear(base, input.preguntaId.slice(0, 4));
      const question = content.questions.find((q) => q.id === input.preguntaId);
      if (!question) throw new HttpError(404, "Pregunta no encontrada.");
      if (question.correcta === null) {
        throw new HttpError(
          422,
          "La pregunta está anulada; el tutor no la explica.",
        );
      }
      const explanation = content.explanations.find((e) =>
        e.id === question.id
      );
      if (!explanation) {
        throw new HttpError(
          503,
          "Todavía no hay explicación publicada para esta pregunta.",
        );
      }
      const system = buildSystemPrompt(question, explanation);
      const dailyLimit = parseDailyLimit(env("TUTOR_DAILY_LIMIT"));
      const apiKey = required("ANTHROPIC_API_KEY");
      // Separate client: do not forward the caller's Authorization to privileged RPCs.
      const admin = clientFactory(url, required("SUPABASE_SERVICE_ROLE_KEY"), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: reservations, error: reservationError } = await admin.rpc(
        "tutor_reservar",
        {
          p_user_id: user.id,
          p_limite: dailyLimit,
        },
      );
      const reservation = reservations?.[0];
      if (
        reservationError || !isRecord(reservation) ||
        typeof reservation.dia !== "string" ||
        !Number.isInteger(reservation.restantes) ||
        Number(reservation.restantes) < -1 ||
        Number(reservation.restantes) >= dailyLimit
      ) {
        throw new HttpError(503, "No se ha podido comprobar el límite diario.");
      }
      const limit = checkDailyLimit(
        dailyLimit - Number(reservation.restantes),
        dailyLimit,
      );
      if (!limit.allowed) {
        return json(429, {
          error: "Has alcanzado el límite diario del tutor.",
          restantes: 0,
        });
      }

      const response = await fetcher("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: env("TUTOR_MODEL") ?? "claude-sonnet-5-5",
          max_tokens: 600,
          system,
          messages: input.mensajes,
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) {
        console.error("tutor: proveedor rechazó la petición", {
          status: response.status,
        });
        throw new HttpError(
          502,
          "El tutor no está disponible. Inténtalo más tarde.",
        );
      }
      const result: unknown = await response.json();
      if (
        !isRecord(result) || !isRecord(result.usage) ||
        !Number.isSafeInteger(result.usage.input_tokens) ||
        Number(result.usage.input_tokens) < 0 ||
        !Number.isSafeInteger(result.usage.output_tokens) ||
        Number(result.usage.output_tokens) < 0
      ) {
        throw new HttpError(
          502,
          "El proveedor devolvió un uso de tokens inválido.",
        );
      }
      // Record billable usage even if the provider returns no usable text.
      const { error: usageError } = await admin.rpc("tutor_registrar_tokens", {
        p_user_id: user.id,
        p_dia: reservation.dia,
        p_tokens_in: result.usage.input_tokens,
        p_tokens_out: result.usage.output_tokens,
      });
      if (usageError) {
        console.error("tutor: no se pudo registrar el consumo", {
          code: usageError.code,
        });
        throw new HttpError(
          503,
          "No se ha podido registrar el consumo del tutor.",
        );
      }
      const respuesta = Array.isArray(result.content)
        ? result.content.filter((block) =>
          isRecord(block) && block.type === "text" &&
          typeof block.text === "string"
        )
          .map((block) => block.text).join("\n").trim()
        : "";
      if (!respuesta) {
        throw new HttpError(
          502,
          "El tutor no ha devuelto una respuesta de texto.",
        );
      }
      return json(200, { respuesta, restantes: limit.restantes });
    } catch (error) {
      if (error instanceof HttpError) {
        return json(error.status, { error: error.message });
      }
      // Do not log JWTs, keys, user messages or raw provider errors.
      console.error("tutor: fallo interno", {
        name: error instanceof Error ? error.name : "Unknown",
      });
      return json(503, { error: "El tutor no está disponible temporalmente." });
    }
  };
}

if (import.meta.main) Deno.serve(createHandler());
