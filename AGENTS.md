# Engineering Rules

- Authorization and premium entitlements are enforced in the database (RLS/security-definer functions) or edge functions, never by client state — client checks can be bypassed.
- Private user data is always scoped to its owner via RLS — IDs alone must never grant access.
- Every external call goes through try/catch with loading, success and error states — the UI must never freeze or fail silently.
- Every score shown to users exposes a breakdown of its components — results must be explainable.
- Randomized engines accept a seed — tests and audits need reproducible output.
- Benchmarks compare games against held-out recent draws not used to generate them, with seeded RNG (lottery + latest contest) — prevents lookahead bias and makes results reproducible.
- vite.config.ts defines fallback public backend URL/key: the publish build runs without the gitignored .env, and without the fallback the live site crashed ("supabaseUrl is required").
- Keep LazyMotion compatible with existing motion components; strict mode crashes the mixed legacy/new animation tree.
- Personalized analysis cache keys include the authenticated owner and every analysis input; aggregate-only keys leak and reuse unrelated results.
- Validate external lottery payloads before rendering and normalize backtest history chronologically; neither transport success nor input order guarantees valid results.
- Validate push destinations against browser push providers before sending; user-owned subscription rows do not make arbitrary endpoints safe.
