# Backend MIR: INF-2 e IA-4

Ejecuta los comandos desde la raíz del repositorio. No hay credenciales
incluidas. Requisitos: Docker accesible, CLI de Supabase 3 y, para las pruebas
TypeScript, Deno 2. Puedes usar la CLI instalada o sustituir `supabase` por
`pnpm dlx supabase`.

## Desarrollo local

```sh
export SUPABASE_TELEMETRY_DISABLED=1
supabase start
supabase status
cp supabase/.env.example supabase/.env.local
```

`start` aplica `migrations/0001_init.sql` a una base nueva. Para aplicar
migraciones pendientes a una base local existente: `supabase migration up`.
Studio: `http://localhost:54323`; correo de prueba: `http://localhost:54324`.
API: `http://127.0.0.1:54321`. El correo local se captura; no requiere SMTP
real.

Las altas públicas están desactivadas. Crea la única usuaria en Studio →
Authentication → Users (o mediante Admin API con la clave de servicio local).
Solicita después un enlace mágico con `shouldCreateUser: false`:

```ts
await supabase.auth.signInWithOtp({
  email: "la-direccion-elegida@example.com",
  options: {
    shouldCreateUser: false,
    emailRedirectTo: "http://localhost:5173/",
  },
});
```

Publica los JSON oficiales generados por `pipeline/` como arrays de objetos; no
se usan los ejemplos de demostración de la app. Para servir `content/`:

```sh
python3 -m http.server 8000 --bind 0.0.0.0 --directory content
supabase functions serve tutor --env-file supabase/.env.local
```

Son procesos en terminales separadas. En `.env.local`, usa
`CONTENT_BASE_URL=http://host.docker.internal:8000` para llegar al host desde el
contenedor; si tu Docker no resuelve ese nombre, usa la IP accesible del host.
No uses `localhost:8000` dentro del contenedor. El contenido aún debe generarse:
se esperan `preguntas-YYYY.json` y `explicaciones-YYYY.json` en esa URL base.
Una petición a un año sin publicar falla sin consumir cuota.

## Proyecto alojado y despliegue

1. Crea un proyecto Supabase y guarda su contraseña de base de datos.
2. En Authentication → configuración de usuarios, desactiva **Allow new users to
   sign up** y las sesiones anónimas. Crea/invita únicamente la cuenta elegida
   desde Authentication → Users. Cierra las altas antes de publicar la app.
3. En Authentication → URL Configuration, fija Site URL al origen HTTPS de la
   PWA y añade la URL exacta de retorno, por ejemplo `https://mir.example.com/`,
   a Redirect URLs. Usa esa misma URL en `emailRedirectTo`. Configura SMTP real
   para entregar los enlaces mágicos. Para pruebas locales se permiten los dos
   retornos Vite de `config.toml`; los teléfonos necesitan una URL accesible.
4. Publica el contenido oficial en una URL HTTPS estable controlada por ti.
5. Enlaza el proyecto, aplica la migración, configura secretos y despliega:

```sh
supabase login
supabase link --project-ref TU_PROJECT_REF
supabase db push --remote
# Edita primero supabase/.env.local con los valores de producción.
supabase secrets set --env-file supabase/.env.local
supabase functions deploy tutor
```

La configuración local de Auth en `config.toml` no configura por sí sola el
proyecto alojado: revisa los ajustes del Dashboard indicados arriba.
`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` los
proporciona el runtime de Edge Functions. Nunca pongas la clave de servicio ni
la de Anthropic en la PWA. Las llamadas al tutor necesitan un **access token de
usuaria** en `Authorization: Bearer ...`; la clave pública del proyecto no
basta.

| Variable del tutor     | Valor / comportamiento                                                |
| ---------------------- | --------------------------------------------------------------------- |
| `CONTENT_BASE_URL`     | URL del directorio de JSON, sin consulta ni fragmento                 |
| `ANTHROPIC_API_KEY`    | Clave de Anthropic, obligatoria                                       |
| `TUTOR_MODEL`          | Por defecto `claude-sonnet-5-5`; verifica disponibilidad en tu cuenta |
| `TUTOR_DAILY_LIMIT`    | Entero positivo, por defecto `40`                                     |
| `TUTOR_ALLOWED_ORIGIN` | Origen exacto de la PWA; por defecto `*`, sin cookies                 |
| `TUTOR_ALLOWED_EMAIL`  | Opcional: correo único autorizado a usar el tutor                     |

La restricción efectiva de altas a una usuaria se realiza desactivando altas y
precreando esa cuenta. `TUTOR_ALLOWED_EMAIL` añade una comprobación en el tutor;
no es una restricción de Auth ni de acceso a las tablas. No depende de un
secreto en el navegador. Los dos teléfonos usan la misma cuenta.

## Contratos y sincronización

`intentos` es un registro de eventos: el móvil genera `id` y conserva el intento
inmutable. `user_id` se obtiene de `auth.uid()` si se omite. El trigger siempre
reemplaza `recibido_en` por `now()` en INSERT y UPDATE, incluso cuando el
cliente envía otra fecha. Cualquier cambio al contenido de un intento existente
se rechaza; no se permite borrarlo desde el cliente.

Para reintentos de subida, usa **`ignoreDuplicates: true`** (equivale a
`ON CONFLICT DO NOTHING`); conserva el mismo UUID:

```ts
await supabase.from("intentos").upsert(filasPendientes, {
  onConflict: "id",
  ignoreDuplicates: true,
});
```

`filasPendientes` debe mapear `preguntaId` → `pregunta_id` y `simulacroId` →
`simulacro_id`. La clave de respuesta oficial no se guarda en los intentos. El
índice `(user_id, recibido_en)` soporta la descarga incremental por usuaria. Usa
`recibido_en` del servidor para el cursor y fusiona por `id`. Si paginas, ordena
también por `id` y no saltes filas con la misma fecha. Un cursor estricto
`> última fecha` puede perder transacciones que confirman fuera de orden: usa
una ventana solapada y reconciliación completa periódica para recuperar esos
casos.

`reportes` permite leer/escribir únicamente las filas propias, incluido
`resuelto`. `tutor_uso` solo permite lectura propia; sus escrituras y RPC de
cuota/tokens son exclusivas de `service_role`. Las tres tablas tienen RLS
habilitada.

Tutor: POST JSON
`{ preguntaId, mensajes: [{ role: 'user' | 'assistant', content }] }`. Admite
1–20 mensajes de 1–2000 caracteres; el primero y último deben ser de la usuaria.
No admite mensajes `system`, herramientas ni contenido multimedia. Solo el
servidor carga la pregunta y explicación. Responde `{ respuesta, restantes }`;
los errores son `{ error }` (429 añade `restantes: 0`). Estados: 400 entrada
inválida, 401 sin sesión, 403 correo no permitido, 404 pregunta ausente, 413
cuerpo excesivo, 415 tipo de contenido, 422 anulada, 429 cuota agotada, 502
fallo del proveedor, 503 contenido/configuración/BD no disponible. OPTIONS
devuelve CORS sin exigir sesión.

`verify_jwt = false` permite que OPTIONS y JWT con firma asimétrica lleguen al
handler: **cada POST verifica la sesión con `auth.getUser()`** antes de acceder
al contenido o gastar cuota. No se confía en claims decodificados en el cliente.

El contenido se conserva en memoria durante cinco minutos (hasta diez años por
worker); los fallos no se cachean. Los días de cuota son **UTC**. La reserva
atómica en PostgreSQL evita exceder el límite con peticiones simultáneas. Cada
petición que consigue reserva consume un mensaje, incluso si el proveedor falla;
las entradas inválidas, anuladas y los fallos de contenido no consumen. Los
contadores de tokens se suman de forma atómica al día de la reserva, también si
la respuesta llega tras medianoche. No hay reintentos automáticos de las RPC ni
de Anthropic, para evitar duplicar reservas/cargos. Una caída del worker o de la
BD entre Anthropic y el registro puede dejar tokens sin registrar; no es un
libro contable de facturación. Los logs de aplicación no incluyen chats ni
secretos.

La plantilla oficial fija la respuesta del prompt, incluso si una explicación
discrepa. Una pregunta anulada no llega a Anthropic. La respuesta generada sigue
siendo texto probabilístico: la UI debe mostrar siempre `correcta` del contenido
oficial, nunca inferirla del chat. El tutor solo recibe texto, no imágenes
clínicas.

## Comprobaciones sin credenciales

```sh
cd supabase/functions/tutor
deno task test
deno task check
deno lint
deno fmt --check
```

Las pruebas de función usan Auth, contenido, RPC y Anthropic simulados; no leen
secretos ni hacen llamadas reales al proveedor. Deno descarga la dependencia
Supabase fijada y guarda `deno.lock`. Las pruebas puras están en `lib_test.ts`.
Si Deno no está instalado, se pueden ejecutar estas pruebas puras con un shim
`globalThis.Deno.test` y un runner TypeScript; las de HTTP requieren además
resolver la importación `npm:` de Supabase.

Con la pila local en marcha, desde la raíz:

```sh
psql 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' \
  -v ON_ERROR_STOP=1 -f supabase/tests/database.sql
```

La prueba SQL usa dos usuarias ficticias dentro de una transacción que revierte:
comprueba RLS, privilegios, intentos inmutables, cursores no falsificables,
subida idempotente, cuota y suma de tokens. Ejecútala en desarrollo.

La prueba de concurrencia necesita Python 3 y `psql`. Usa conexiones separadas,
crea una usuaria temporal y la elimina al terminar. Solo en una base de
desarrollo:

```sh
PGHOST=127.0.0.1 PGPORT=54322 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres \
  python3 supabase/tests/concurrency.py
```

Lanza 80 reservas en paralelo con límite 40 y comprueba 40 aceptadas, 40
rechazadas, además de 40 registros de tokens simultáneos sin pérdidas.

Referencias oficiales:
[configuración local](https://supabase.com/docs/guides/local-development/cli/config),
[autenticación de funciones](https://supabase.com/docs/guides/functions/auth),
[privilegios de funciones SQL](https://supabase.com/docs/guides/database/functions),
[Messages de Anthropic](https://platform.claude.com/docs/en/build-with-claude/working-with-messages).
