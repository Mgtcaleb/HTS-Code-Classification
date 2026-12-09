# HTS Code Classification

From the project directory, install dependencies with `npm ci`, then run `npm start`.
Open http://localhost:3000 and enter a product description. Try `plastic water bottle`
to exercise the built-in catalog without AI credentials. Check `/api/ping` for service status.

For AI-assisted lookups, set `HF_TOKEN` or `OPENROUTER_API_KEY` in a local `.env`
and restart. Teaching requires `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` plus
the project's database tables. Live tariff details depend on external services;
a suggested code is not an official customs determination.