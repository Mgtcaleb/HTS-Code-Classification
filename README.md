# HTS Code Classification

From the project directory, install dependencies with `npm ci`, then run `npm start`.
Open http://localhost:3000 and enter a product description. Try `plastic water bottle`
to exercise the built-in catalog without AI credentials. Check `/api/ping` for service status.

For AI-assisted lookups, set `HF_TOKEN` or `OPENROUTER_API_KEY` in a local `.env`
and restart. Teaching requires `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` plus
the project's database tables. Live tariff details depend on external services;
a suggested code is not an official customs determination.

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