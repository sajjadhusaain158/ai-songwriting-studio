# MelodyAI

Songwriting studio for original lyrics and music prompts.

Generation calls Groq from the server through `src/lib/ai` after Supabase reserves credits for the signed-in user. New accounts start with 10 credits. Lyrics cost 5 and music prompts cost 2. A failed model call refunds the hold. Successful results are stored in `generations`, and the deduction is stored in `credit_transactions`. The interface does not invent balances or model output.

## Setup

1. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key, and Groq key.
2. Apply both files in `supabase/migrations` in filename order.
3. Install and run:

```bash
npm install
npm run dev
```

`GROQ_MODEL` is optional. Leave it unset to use `openai/gpt-oss-120b`.

Generation needs `GROQ_API_KEY`, the Supabase variables, and a signed-in user. The database functions use `auth.uid()` and do not accept a user id or a balance from the client.
