# HTS Code Classification

From the project directory, install dependencies with `npm ci`, then run `npm start`.
Open http://localhost:3000 and enter a product description. Try `plastic water bottle`
to exercise the built-in catalog without AI credentials. Check `/api/ping` for service status.

For AI-assisted lookups, set `HF_TOKEN` or `OPENROUTER_API_KEY` in a local `.env`
and restart. Teaching requires `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` plus
the project's database tables. Live tariff details depend on external services;
a suggested code is not an official customs determination.

## Semantic descriptions/ranking — `sentence-transformers/all-MiniLM-L6-v2`

Product descriptions (the India Description column) and HS-candidate ranking
are enriched with embeddings from
[`sentence-transformers/all-MiniLM-L6-v2`](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
(384-dim, runs locally via `@huggingface/transformers` ONNX — no API key or
per-call cost). On the first start the model downloads to the local Hugging
Face cache (~90 MB fp32) and warms in the background; check
`GET /api/ping` → `embeddings: "ready" | "loading" | "failed" | "disabled"`.
If the model cannot load, descriptions/ranking silently fall back to the
regex heuristic path.

Optional `.env` overrides:

```
EMBEDDINGS_ENABLED=false                      # disable entirely
EMBED_MODEL=Xenova/all-MiniLM-L6-v2           # quantized mirror (~23 MB, faster cold start)
EMBED_DTYPE=q8                                # inferred from EMBED_MODEL when unset; the canonical repo has no model_quantized.onnx, so q8 only works with the Xenova mirror
EMBED_LOAD_TIMEOUT_MS=180000                  # how long a description waits for a cold model load
```

## GSTZen HSN Code Validator (India)

Validates Indian HSN/SAC codes using the official GSTZen API
(`https://my.gstzen.in/api/hsn-code-validator-api/`, Token auth).
Find your API key next to your GSTZen profile page and add it to `.env`:

```
ENABLE_GSTZEN_VALIDATOR=true
GSTZEN_API_TOKEN=your_gstzen_api_key

# (Alternative variable name — same key, either one works:)
# GSTZEN_CSRF_TOKEN=your_gstzen_api_key
```

Endpoints:

- `POST /api/validate-hsn` — body `{ "hsnCode": "09024020" }`
- `POST /api/auto-fetch-hsn` — body `{ "productTitle": "Society Tea Leaf Tea 1.25 kg" }`
- `POST /api/search-gstzen-master` — body `{ "query": "tea" }`

`/api/ping` reports `gstzen` as `true`/`false`/`disabled`.