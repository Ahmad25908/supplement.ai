# LEARNING.md: SupplementAI seekhne ki diary

Har step mein: kya banaya, kaun si file kya karti hai, aur kaise test karein.

---

## Step 1: Setup + Login + Upload page

### Kya banaya
Project ka dhancha, login/signup, dashboard, aur claim upload form (PDFs + photos).

### Bari baatein (concepts)
- **Next.js App Router:** `app/` folder ka har folder ek URL hai. `app/login/page.tsx` = `/login`.
- **Server Component vs Client Component:** Default mein page server par chalta hai (database seedha parh sakta hai). Jis file ke upar `"use client"` ho woh browser mein chalti hai (buttons, forms, typing ke liye).
- **Route group `(app)`:** Brackets wala folder URL mein nahi aata. Hum ne isay is liye banaya ke logged-in pages ek hi layout (Nav bar) share karein.
- **Supabase Auth:** Login system. Session cookie mein rehta hai.
- **RLS (Row Level Security):** Database ka niyam: "user sirf apni rows dekh sake". Is ki wajah se code mein galti ho bhi jaye to doosre ka data leak nahi hota.
- **Signed upload URL:** Server file ka rasta check karke ek ek-dafa wala token deta hai. Browser file seedha Supabase Storage ko bhejta hai. Is se Vercel ki ~4.5 MB limit se bach jate hain.
- **proxy.ts:** Next.js 16 mein `middleware.ts` ka naya naam. Har request se pehle chalta hai. Hum ne login check yahan rakha.
- **zod:** Input ko check karta hai (galat data aaye to saaf error).

### Files aur un ka kaam

| File | Kaam |
|---|---|
| `package.json` | Packages ki list aur commands (`npm run dev`, `npm run build`) |
| `next.config.ts` | Next.js settings (abhi khali) |
| `postcss.config.mjs` | Tailwind CSS ko chalata hai |
| `.env.example` | Keys ke **naam** (values nahi). Copy karke `.env.local` banate hain |
| `lib/constants.ts` | Shared rules: bucket ka naam, max size, file types, claim statuses |
| `supabase/migrations/001_init.sql` | Saare tables + RLS + auto "company" row + private storage bucket |
| `lib/supabase/env.ts` | `.env.local` se keys parhta hai, na ho to saaf error |
| `lib/supabase/client.ts` | Browser ke liye Supabase client |
| `lib/supabase/server.ts` | Server ke liye Supabase client (cookie se user pehchanta hai) |
| `lib/supabase/admin.ts` | Service-role client (RLS bypass). Sirf server, baad mein pipeline ke liye |
| `lib/supabase/session.ts` | Session refresh + redirect rules (guest ko `/login`, logged-in ko `/dashboard`) |
| `proxy.ts` | Har request par `session.ts` chalata hai |
| `lib/api.ts` | API routes ke liye "kaun login hai?" helper |
| `app/auth/callback/route.ts` | Email confirm link yahan aata hai, login session banta hai |
| `app/auth/signout/route.ts` | Log out |
| `app/api/claims/route.ts` | `GET` claims ki list, `POST` naya claim |
| `app/api/upload/route.ts` | `POST` rules check + signed tokens, `PATCH` files ko "uploaded" mark karna |
| `app/layout.tsx` | Har page ka bahari HTML shell |
| `app/globals.css` | Tailwind import + base colors |
| `app/page.tsx` | Temporary home (asli landing Step 5 mein) |
| `components/AuthForm.tsx` | Login/signup form (dono ke liye ek hi) |
| `app/login/page.tsx`, `app/signup/page.tsx` | In pages ke wrapper |
| `components/Nav.tsx` | Upar ki bar + Log out |
| `components/StatusBadge.tsx` | Rang wala status label |
| `app/(app)/layout.tsx` | Logged-in pages ka layout, user check karta hai |
| `app/(app)/dashboard/page.tsx` | Claims ki table |
| `components/UploadForm.tsx` | Upload form: claim banao, tokens lo, files bhejo, confirm karo |
| `app/(app)/claims/new/page.tsx` | Form wala page |
| `app/(app)/claims/[id]/page.tsx` | Claim page (abhi sirf uploaded files dikhata hai) |

### Upload ka flow
```
Browser                      Our server (/api)                 Supabase
  | POST /api/claims  ---------> insert claim ---------------->  claims table
  | POST /api/upload  ---------> check rules, insert files ---->  files table
  |  <---- signed tokens -------  createSignedUploadUrl -------->  Storage
  | upload each file (token) ------------------------------->  Storage bucket
  | PATCH /api/upload ---------> uploaded = true -------------->  files table
```

### Aap ke kaam (testing se pehle)
1. Supabase mein `supabase/migrations/001_init.sql` ko SQL Editor mein chalana.
2. Auth, Providers, Email mein **"Confirm email" band** karna (testing asaan hogi).
3. `.env.local` mein keys.

### Kaise test karein
`npm install`, phir `npm run dev`, phir http://localhost:3000 kholen:
1. Sign up, phir Dashboard khulna chahiye (khali).
2. `+ New claim`, address aur 2 PDFs, phir "Create claim & upload".
3. Claim page par files ke saamne "✓" dikhna chahiye.
4. Dashboard par claim `draft` status ke saath dikhe.
5. Log out karke seedha `/dashboard` kholen, phir `/login` par bhej dena chahiye.
