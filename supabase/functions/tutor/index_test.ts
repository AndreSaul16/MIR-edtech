import { createHandler } from "./index.ts";
import { assert, explanation, question } from "./fixtures.ts";

type Options = {
  authFails?: boolean;
  anonymous?: boolean;
  remaining?: number;
  reservationFails?: boolean;
  usageFails?: boolean;
  providerStatus?: number;
  noText?: boolean;
  cancelled?: boolean;
  missingExplanation?: boolean;
  missingQuestion?: boolean;
  contentStatus?: number;
  allowedEmail?: string;
};

function setup(options: Options = {}) {
  const fetches: string[] = [];
  const rpcCalls: { name: string; args: Record<string, unknown> }[] = [];
  const clientOptions: unknown[] = [];
  const bodies: Record<string, unknown>[] = [];
  let clock = 0;
  const environment: Record<string, string> = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "test-anon",
    SUPABASE_SERVICE_ROLE_KEY: "test-service",
    CONTENT_BASE_URL: "https://content.example/content/",
    ANTHROPIC_API_KEY: "test-anthropic",
    ...(options.allowedEmail
      ? { TUTOR_ALLOWED_EMAIL: options.allowedEmail }
      : {}),
  };
  const handler = createHandler({
    env: (name) => environment[name],
    now: () => clock,
    createClient: ((_url: string, key: string, config: unknown) => {
      clientOptions.push(config);
      if (key === "test-anon") {
        return {
          auth: {
            getUser: () =>
              Promise.resolve({
                data: {
                  user: options.authFails ? null : {
                    id: "test-user",
                    email: "student@example.com",
                    is_anonymous: options.anonymous,
                  },
                },
                error: options.authFails ? { message: "invalid JWT" } : null,
              }),
          },
        };
      }
      assert(key === "test-service");
      return {
        rpc: (name: string, args: Record<string, unknown>) => {
          rpcCalls.push({ name, args });
          if (name === "tutor_reservar") {
            return Promise.resolve({
              data: [{ dia: "2026-11-07", restantes: options.remaining ?? 39 }],
              error: options.reservationFails ? {} : null,
            });
          }
          assert(name === "tutor_registrar_tokens");
          return Promise.resolve({
            error: options.usageFails ? { code: "DB_ERROR" } : null,
          });
        },
      };
    }) as unknown as NonNullable<
      Parameters<typeof createHandler>[0]
    >["createClient"],
    fetch: ((url, init) => {
      const address = String(url);
      fetches.push(address);
      if (address.endsWith("preguntas-2026.json")) {
        return Promise.resolve(Response.json(
          options.missingQuestion ? [] : [{
            ...question,
            correcta: options.cancelled ? null : question.correcta,
          }],
          { status: options.contentStatus ?? 200 },
        ));
      }
      if (address.endsWith("explicaciones-2026.json")) {
        return Promise.resolve(
          Response.json(options.missingExplanation ? [] : [explanation]),
        );
      }
      assert(address === "https://api.anthropic.com/v1/messages");
      assert(new Headers(init?.headers).get("x-api-key") === "test-anthropic");
      bodies.push(JSON.parse(String(init?.body)));
      return Promise.resolve(Response.json({
        content: options.noText
          ? []
          : [{ type: "text", text: "La opción oficial es la 2." }],
        usage: { input_tokens: 123, output_tokens: 42 },
      }, { status: options.providerStatus ?? 200 }));
    }) as typeof fetch,
  });
  return {
    handler,
    fetches,
    rpcCalls,
    clientOptions,
    bodies,
    advanceClock: () => {
      clock += 300_001;
    },
  };
}

function request(
  body: unknown = {
    preguntaId: question.id,
    mensajes: [{ role: "user", content: "¿Por qué?" }],
  },
  authorization = "Bearer test-user-jwt",
) {
  return new Request("https://example.supabase.co/functions/v1/tutor", {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

Deno.test("CORS preflight succeeds without a session, GET is rejected", async () => {
  const { handler, fetches } = setup();
  const response = await handler(
    new Request("https://example.test", { method: "OPTIONS" }),
  );
  assert(
    response.status === 204 &&
      response.headers.get("Access-Control-Allow-Origin") === "*",
  );
  assert((await handler(new Request("https://example.test"))).status === 405);
  assert(fetches.length === 0);
});

Deno.test("missing, invalid, anonymous and disallowed sessions cannot call the provider", async () => {
  for (
    const options of [{ authFails: true }, { anonymous: true }, {
      allowedEmail: "someone@example.com",
    }]
  ) {
    const { handler, fetches, rpcCalls } = setup(options);
    assert([401, 403].includes((await handler(request())).status));
    assert(fetches.length === 0 && rpcCalls.length === 0);
  }
  const { handler } = setup();
  assert((await handler(request(undefined, ""))).status === 401);
  assert((await handler(request(undefined, "Basic invalid"))).status === 401);
});

Deno.test("success verifies Authorization, loads server context, caches and logs usage", async () => {
  const { handler, clientOptions, fetches, rpcCalls, bodies, advanceClock } =
    setup({ allowedEmail: "STUDENT@example.com" });
  const response = await handler(request());
  assert(response.status === 200);
  const body = await response.json();
  assert(body.respuesta.includes("oficial") && body.restantes === 39);
  assert(JSON.stringify(clientOptions[0]).includes("Bearer test-user-jwt"));
  assert(!JSON.stringify(clientOptions[1]).includes("Authorization"));
  assert(
    bodies[0].max_tokens === 600 && bodies[0].model === "claude-sonnet-5-5",
  );
  assert(String(bodies[0].system).includes("respuesta correcta fija = 2"));
  assert(
    rpcCalls[0].args.p_user_id === "test-user" &&
      rpcCalls[0].args.p_limite === 40,
  );
  assert(
    rpcCalls[1].args.p_tokens_in === 123 &&
      rpcCalls[1].args.p_tokens_out === 42,
  );
  assert(rpcCalls[1].args.p_dia === "2026-11-07");
  await handler(request());
  assert(
    fetches.filter((url) => url.endsWith("preguntas-2026.json")).length === 1,
  );
  advanceClock();
  await handler(request());
  assert(
    fetches.filter((url) => url.endsWith("preguntas-2026.json")).length === 2,
  );
});

Deno.test("invalid input, anuladas, missing questions/explanations and content outages do not consume quota", async () => {
  const invalid = setup();
  assert(
    (await invalid.handler(request({ preguntaId: "../secret", mensajes: [] })))
      .status === 400,
  );
  assert(invalid.fetches.length === 0);
  for (
    const [options, status] of [
      [{ cancelled: true }, 422],
      [{ missingQuestion: true }, 404],
      [{ missingExplanation: true }, 503],
      [{ contentStatus: 503 }, 503],
    ] as [Options, number][]
  ) {
    const { handler, rpcCalls } = setup(options);
    assert((await handler(request())).status === status);
    assert(rpcCalls.length === 0);
  }
});

Deno.test("quota exhaustion and reservation failures prevent provider calls", async () => {
  for (
    const [options, status] of [[{ remaining: -1 }, 429], [{
      reservationFails: true,
    }, 503]] as [Options, number][]
  ) {
    const { handler, bodies } = setup(options);
    const response = await handler(request());
    assert(response.status === status);
    if (status === 429) assert((await response.json()).restantes === 0);
    assert(bodies.length === 0);
  }
  const last = setup({ remaining: 0 });
  assert((await (await last.handler(request())).json()).restantes === 0);
});

Deno.test("provider and logging failures return controlled errors; empty text still logs tokens", async () => {
  for (
    const [options, status] of [
      [{ providerStatus: 429 }, 502],
      [{ usageFails: true }, 503],
      [{ noText: true }, 502],
    ] as [Options, number][]
  ) {
    const { handler, rpcCalls } = setup(options);
    const response = await handler(request());
    assert(response.status === status);
    assert(!JSON.stringify(await response.json()).includes("test-anthropic"));
    assert(rpcCalls.length === (options.providerStatus ? 1 : 2));
  }
});

Deno.test("body parser handles malformed JSON, unsupported media types and oversized streams", async () => {
  for (
    const [body, contentType, status] of [["{", "application/json", 400], [
      "{}",
      "text/plain",
      415,
    ], ["x".repeat(192_001), "application/json", 413]] as const
  ) {
    const { handler } = setup();
    const response = await handler(
      new Request("https://example.test", {
        method: "POST",
        headers: { Authorization: "Bearer test", "Content-Type": contentType },
        body,
      }),
    );
    assert(response.status === status);
  }
});
