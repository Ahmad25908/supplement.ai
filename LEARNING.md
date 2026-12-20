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
| `app/page.tsx` | Landing page (Step 5) |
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

### Supabase setup (ho chuka hai)
- Naya project `supplement-ai` (region us-east-1, free plan) Supabase MCP se banaya.
- `001_init.sql` aur `002_lock_down_handle_new_user.sql` MCP se apply kiye (repo ki `supabase/migrations/` mein bhi hain).
- Security advisor ne bataya ke `handle_new_user()` API se bulai ja sakti thi. `002` ne is ka execute permission hata diya. Ab advisor mein 0 warnings.
- `.env.local` mein sirf URL aur publishable key hai (public hoti hai, RLS usay safe rakhti hai).
- **Abhi baqi (aap ke kaam):** Authentication, Sign In / Providers, Email mein **"Confirm email" band** karein, warna naye user ko email confirm karna paray ga. Yeh setting MCP se nahi badalti.
- **Service role key** Step 3 mein chahiye hogi (pipeline ke liye). Step 1 mein nahi.

### Kaise test karein (aap)
`npm install`, `npm run dev`, phir http://localhost:3000:
1. Sign up, phir Dashboard khulna chahiye (khali).
2. `+ New claim`, address aur 2 PDFs, phir "Create claim & upload".
3. Claim page par files ke saamne "✓" dikhna chahiye.
4. Dashboard par claim `draft` status ke saath dikhe.
5. Log out karke seedha `/dashboard` kholen, `/login` par bhej dena chahiye.

### Jo test hua (mere taraf se, real Supabase par)
- Galat password par "Invalid login credentials" dikha, sahi par dashboard khula.
- Claim banaya, 3 files (2 PDF + 1 photo) upload hui, Storage mein exact bytes ke saath mili.
- RLS: doosre user ko 0 claims/files/storage objects dikhe, maalik ko 1/3/3.
- Log out ke baad `/dashboard` dobara `/login` par gaya.
- Test user aur uska data delete kar diya.

### Sandbox ki ek khaas baat (sirf cloud container mein)
Container mein Node ka server process proxy tab hi use karta hai jab `NODE_USE_ENV_PROXY=1` set ho. Warna server Supabase se user verify nahi kar pata aur login ke baad `/login` par wapas bhej deta hai. Aap ke laptop ya Vercel par yeh masla nahi hota.

---

## Step 2: PDF padhna (extraction)

### Kya banaya
Claim page par "Read PDFs" button. Carrier aur contractor PDFs ka text nikalta hai, AI se line items (code, description, qty, unit, price, total) banwata hai, aur `line_items` table mein save karta hai. Dono estimates claim page par tables mein dikhte hain.

### Bari baatein (concepts)
- **PDF se text:** `unpdf` library PDF ke andar likha text nikalti hai. Scan (sirf tasveer) wali PDF mein text nahi hota, to saaf error milta hai ("upload a text-based PDF"). OCR baad mein.
- **Chunking:** Lambi PDF ko ~12,000 characters ke tukron mein baant kar AI ko bhejte hain. Limit 12 tukre per file (kharcha control).
- **JSON mode + zod:** AI se sirf JSON maangte hain, phir zod se shape check karte hain. Galat shape aaye to save nahi hota. Agar number likha nahi to AI ko `null` dena hai, andaza nahi lagana.
- **Admin client:** Pehle user ke apne client se check karte hain ke claim usi ka hai (RLS). Uske baad hi admin client se `line_items` likhte hain, kyunke users ko in tables mein likhne ki ijazat nahi.
- **All-or-nothing:** Pehle saari files extract hoti hain, phir purani line items delete karke nayi insert hoti hain. Beech mein fail ho to purana data safe rehta hai.
- **ai_usage:** Har AI call ke tokens aur andazan kharcha table mein jata hai. Prices `lib/ai/llm.ts` mein estimates hain, provider ki site se check karein.

### Files aur un ka kaam

| File | Kaam |
|---|---|
| `lib/ai/llm.ts` | AI ko call karke JSON wapas lata hai (DeepSeek ya OpenAI) aur `ai_usage` mein likhta hai |
| `lib/pipeline/extract.ts` | Poora extraction: storage se PDF, text, chunks, AI, zod check, `line_items` save, `pipeline_steps` status |
| `app/api/claims/[id]/extract/route.ts` | `POST` yeh sab chalata hai (ownership check pehle) |
| `components/ExtractButton.tsx` | "Read PDFs" button, kaam ke baad page refresh |
| `app/(app)/claims/[id]/page.tsx` | Ab line items ke tables aur last error bhi dikhata hai |

### Aap ke setup ke kaam
`.env.local` mein ye add karein (naam `.env.example` mein hain):
- `SUPABASE_SERVICE_ROLE_KEY` (Supabase, Project Settings, API). Sirf server par, kabhi browser ya git mein nahi.
- `DEEPSEEK_API_KEY`

### Kaise test karein
1. `npm run dev`, login karein, ek claim banayein jis mein 1 carrier PDF aur 1 contractor PDF (text wali) ho.
2. Claim page par "Read PDFs" dabayein. Ek minute tak lag sakta hai.
3. Dono estimates ki tables dikhni chahiye. Dashboard par status `draft` hi rehta hai (analysis Step 3 mein).
4. Scan wali PDF dein to laal error aana chahiye. Dobara dabane se purani items replace hoti hain.

### Jo test hua (mere taraf se)
- `tsc`, `eslint` aur `next build` pass.
- `unpdf` ek banayi hui PDF se text sahi nikal raha hai.
- **Abhi tak real AI ya Supabase ke saath test nahi hua**: is container mein service role key aur DeepSeek key nahi hain. Keys lagane ke baad upar wala test chalayein.

---

## Step 3: Estimates ka muqabla (findings)

### Kya banaya
Claim page par "Compare estimates" button. Contractor ke har item ko carrier ke item se milata hai aur teen qism ke findings banata hai: **Missing** (carrier mein hai hi nahi), **Quantity gap** (carrier ne kam quantity di), **Price gap** (carrier ka unit price kam). Har finding ke saath "kyun" (reason) aur andazan value ka source likha hota hai.

### Bari baatein (concepts)
- **Pehle code, phir AI:** Pehle item codes exact match hote hain. Bache hue items ko AI sirf *jorta* hai (index ke pairs). Agar yaqeen na ho to match nahi karta.
- **Hisab AI nahi karta:** Missing/gap aur dollar value sab normal code se nikalte hain (`buildFindings`). AI ko numbers ka andaza lagane nahi dete.
- **Tolerance:** Quantity mein 1% aur price mein 2% tak farq ignore hota hai (rounding ki wajah se).
- **est_value sirf andaza hai:** `value_source` batata hai ke price contractor ka hai, carrier ka, ya `needs_pricing` (price hi nahi mila, to total mein nahi gina jata).
- **Unit alag ho (SQ vs LF):** Quantity gap nahi banta, kyunke barabari ghalat hogi.
- **Claim status:** Comparison poori ho to claim `ready`, fail ho to `failed`.

### Files aur un ka kaam

| File | Kaam |
|---|---|
| `lib/pipeline/analyze.ts` | Matching, `buildFindings` ka hisab, `findings` save, `pipeline_steps` status |
| `app/api/claims/[id]/analyze/route.ts` | `POST` yeh chalata hai (ownership check pehle) |
| `components/AnalyzeButton.tsx` | "Compare estimates" button |
| `app/(app)/claims/[id]/page.tsx` | Findings table, kul andazan total, error |

### Kaise test karein
Step 2 ki keys lagayein, "Read PDFs" chalayein, phir "Compare estimates". Table mein har row ka reason parhein aur apni PDFs se mila kar dekhein. Dobara dabane se purane findings replace hote hain.

### Jo test hua (mere taraf se)
- `tsc`, `eslint`, `next build` pass.
- Hisab ka chhota test: missing ($800), quantity gap (5 SQ x $300 = $1,500), price gap (25 x $50 = $1,250) sahi aaye, aur barabar item par kuch nahi bana.
- AI matching aur database real keys ke bina test nahi hue.

---

## Step 4: Supplement letter

### Kya banaya
Findings ke baad claim page par "Write letter" button. Letter banta hai, aap usay edit karte hain, "reviewed" tick karte hain, copy/download karte hain, aur "Mark as sent" se status `sent` hota hai. Company ka naam aur signature naye **Settings** page se aate hain (Nav mein link).

### Bari baatein (concepts)
- **AI sirf alfaz likhta hai, numbers nahi:** AI ko sirf opening aur closing paragraph likhne ko kaha hai, aur hukm hai ke koi dollar/quantity/naam na likhe. Items ki list aur total `lib/pipeline/letter.ts` mein code se banti hai (findings table se), is liye letter mein aisa number nahi aa sakta jo analysis ne nahi nikala.
- **Insaan ka review zaroori:** Letter naya bane to `reviewed` wapas false ho jata hai. "Mark as sent" tab hi chalta hai jab reviewed tick ho aur edits saved hon.
- **Browser se seedha save:** `letters` aur `companies` tables par RLS maalik ko likhne deti hai, is liye edits browser se Supabase ko jate hain (API route nahi chahiye). Sirf AI wala hissa server route se chalta hai.
- **Regenerate:** Purana letter (edits samait) replace hota hai, is liye pehle confirm poochta hai.
- **"Mark as sent" email nahi bhejta:** Yeh sirf status badalta hai. Aap letter copy/download karke khud bhejte hain.

### Files aur un ka kaam

| File | Kaam |
|---|---|
| `lib/pipeline/letter.ts` | AI se intro/closing, code se items + total, `letters` mein save |
| `app/api/claims/[id]/letter/route.ts` | `POST` letter banata hai (ownership check pehle) |
| `components/LetterEditor.tsx` | Edit box, save, reviewed, copy, download, mark sent |
| `components/CompanyForm.tsx`, `app/(app)/settings/page.tsx` | Company naam + signature |
| `components/Nav.tsx`, claim page | Settings link, letter section |

### Kaise test karein
1. Settings mein naam aur signature save karein.
2. Findings ban jane ke baad "Write letter". Items aur total ko findings table se milayein.
3. Kuch edit karein, "Save edits", phir reviewed tick, phir "Mark as sent": dashboard par status `sent`.

### Jo test hua (mere taraf se)
- `tsc`, `eslint`, `next build` pass.
- AI wala hissa aur database real keys ke bina test nahi hua.

---

## Step 5: Landing page

### Kya banaya
`app/page.tsx` ab asli landing page hai: headline, "How it works" ke 4 steps, "Built to be checked" ke 4 nukte, aur footer disclaimer. Sirf asli features ka zikr hai (koi jhoote reviews, numbers ya customer logos nahi).

### Bari baatein
- **Server Component mein login check:** Page server par `getUser()` chalata hai. Logged-in aadmi ko "Go to dashboard" dikhta hai, guest ko Sign up / Log in. Is se page har request par server par banta hai (static nahi).
- **Content ko arrays mein rakha:** `STEPS` aur `POINTS` badal kar text badla ja sakta hai, markup nahi chhedna parta.
- **Do ahem lafz:** Disclaimer batata hai ke dollar values andaza hain, guarantee nahi.

### Kaise test karein
`npm run dev`: logout hoke `/` kholen (Sign up/Log in dikhein), login karke `/` kholen (Dashboard dikhe). Phone jaisi chhoti screen par bhi dekhein, cards neeche neeche aane chahiye.

### Jo test hua (mere taraf se)
`tsc`, `eslint`, `next build`, aur desktop + mobile screenshot (guest view) dekhe, layout theek hai. Logged-in view browser mein nahi dekha.

---

## Step 6: Photos aur checklist

### Kya banaya
Findings ke neeche "Check photos" button (jab claim mein photos hon). AI har photo dekhta hai aur batata hai ke koi aisi cheez nazar aa rahi hai jo aksar estimates mein reh jati hai (drip edge, flashing, ice & water shield wagaira). Jo cheez carrier ke estimate mein pehle se hai ya pehle se finding hai, woh chhor di jati hai. Baqi "from photo" label ke saath findings mein aati hain, us photo ke naam aur "kya dikha" ke saath.

### Bari baatein (concepts)
- **Checklist ek band list hai:** `lib/constants.ts` mein `CHECKLIST`. AI sirf us list ke `id` mein se chun sakta hai (zod `enum` se check hota hai). Apni taraf se nayi cheez ya price nahi bana sakta.
- **Dohra filter code karta hai:** Har checklist item ke `keywords` hain. Agar carrier ki line items ya maujooda findings mein wo lafz mil jaye to flag nahi hota (`covered`). Is se jhoote "missing" kam hote hain.
- **Koi dollar andaza nahi:** Photo se quantity ya price pata nahi chalti, is liye `est_value` null aur `value_source = needs_pricing`. Yeh kul andazan total mein nahi jurte aur letter mein "pricing to be determined" likha aata hai.
- **Vision model:** DeepSeek tasveer nahi dekh sakta, is liye is step mein OpenAI `gpt-4o-mini` use hota hai (`OPENAI_API_KEY` chahiye). Photo ka 10 minute wala signed URL model ko dete hain, file server se pass nahi hoti.
- **3 photos ek saath:** `mapLimit` ek waqt mein 3 AI calls chalata hai (tez, lekin rate limit se bacha hua).
- **Dobara comparison chalane par:** "Compare estimates" saare findings (photo wale samait) mita deta hai aur photo step bhi reset karta hai, to photos dobara check karni parti hain.

### Files aur un ka kaam

| File | Kaam |
|---|---|
| `lib/constants.ts` | `CHECKLIST` (id, naam, keywords, hint) |
| `lib/ai/llm.ts` | Ab `images` bhi le sakta hai |
| `lib/pipeline/photos.ts` | Photos check, filter, `findings` save |
| `app/api/claims/[id]/photos/route.ts` | `POST` (ownership check pehle) |
| `components/PhotosButton.tsx` | "Check photos" button |
| `lib/pipeline/analyze.ts`, claim page | Reset ka rule, "from photo" label, status text |

### Aap ke setup ke kaam
`.env.local` mein `OPENAI_API_KEY` add karein.

### Kaise test karein
1. Claim mein kuch roof photos upload karein, "Read PDFs", "Compare estimates", phir "Check photos".
2. "from photo" wali rows ko photo se milayein: kya wakai wo cheez photo mein hai? Kya carrier ne wo pehle se likhi hui to nahi?
3. Letter dobara banayein: photo items "pricing to be determined" ke saath aane chahiye.

### Jo test hua (mere taraf se)
- `tsc`, `eslint`, `next build` pass.
- AI, vision aur database real keys ke bina test nahi hue. Photo ki asli sahi-pan ka andaza sirf real photos par ho sakta hai.

---

## Step 7: Pakka karna aur deploy ki tayyari

### Kya banaya
- **Tests** (`npm test`): hisab (missing / quantity gap / price gap, tolerance, alag units) aur PDF chunking ke 13 tests.
- **Kharche ki hadd** (`lib/limits.ts`): ek claim par $2 ya ek user ki 24 ghante mein 400 AI calls se zyada ho to AI routes 429 de deti hain.
- **Security headers** (`next.config.ts`).
- **README** mein local chalane aur Vercel deploy ke poore steps, env variables ki table, Supabase redirect URL, aur known limitations.

### Bari baatein
- **Pure functions alag file mein:** Test karne ke liye `buildFindings` ab `lib/pipeline/findings.ts` mein hai aur `chunkPages` `lib/pipeline/chunk.ts` mein. In mein na `server-only` hai na AI, to seedha `node --test` se chalte hain. Is ka fayda: paison se juda hisab ab tests se bacha hua hai.
- **Node ka apna test runner:** `vitest` install nahi hua (package version conflict), aur zaroorat bhi nahi thi. Node 22 `.ts` files seedha chala deta hai.
- **Limit AI se pehle check hoti hai**, ownership check ke baad, taake koi bug ya ghalat istemal bill na barha sake.

### Jo abhi baqi hai (known limitations)
- Scan wali PDFs ke liye OCR nahi.
- Agar server request beech mein mar jaye to claim `processing` mein atak sakta hai. Haath se `claims.status` ko `draft` kar den. Asli hal: pipeline step par timestamp aur job queue.
- Asli keys ke saath poora flow abhi tak chala kar nahi dekha gaya.

### Jo test hua (mere taraf se)
`npm test` 13/13 pass, `tsc`, `eslint`, `next build`.

---

## Step 8: Logo aur PDF letter

### Kya banaya
- **Settings mein logo:** PNG ya JPG, 2 MB tak. Upload, preview, aur "Remove".
- **"Download PDF"** button letter ke neeche: saved letter ka PDF, upar logo ke saath (US Letter size, lambi letter kai pages par).

### Bari baatein (concepts)
- **Logo usi private bucket mein:** Rasta `<user_id>/logo/<uuid>.png`. Storage ka RLS pehla folder = user id check karta hai, is liye nayi migration nahi chahiye thi. Naya logo save hone ke baad purana delete hota hai.
- **PDF server par banta hai (`pdf-lib`):** Pure JavaScript library, koi browser ya Chrome nahi chahiye, Vercel par chal jata hai. Text khud wrap karte hain aur page bhar jaye to naya page.
- **Font ki hadd:** Built-in Helvetica sirf Latin-1 (English waghaira) ke huroof jaanta hai. Koi aur character (jaise ₹ ya ✓) `?` ban jata hai, crash nahi hota.
- **Saved letter hi PDF banta hai:** Edits save na hon to button band rehta hai, taake PDF aur screen mein farq na ho.
- **Logo kharab ho to bhi letter mile:** Logo load na ho to PDF bina logo ke ban jata hai.
- **Sab user ke client se:** PDF route letter aur logo user ke apne Supabase client se parhta hai, to RLS khud guarantee karta hai ke kisi aur ka letter na mile.

### Files aur un ka kaam

| File | Kaam |
|---|---|
| `lib/letter-pdf.ts` | Text + logo se PDF (wrap, pages, safe characters) |
| `app/api/claims/[id]/letter/pdf/route.ts` | `GET` PDF download |
| `components/CompanyForm.tsx`, `app/(app)/settings/page.tsx` | Logo upload / preview / remove |
| `components/LetterEditor.tsx` | "Download PDF" button |
| `tests/letter-pdf.test.ts` | PDF ke 4 tests |

### Kaise test karein
1. Settings mein logo upload karein, preview dikhe.
2. Claim ka letter save karein, "Download PDF": logo upar, text saaf, lambi letter ho to dusra page.
3. Kuch edit karein (save na karein): PDF button band hona chahiye.

### Jo test hua (mere taraf se)
- `npm test` 17/17 pass (naye: valid PDF, kai pages, ajeeb characters, kharab logo).
- Ek namoona letter logo ke saath PDF bana kar dekha, layout theek tha.
- `tsc`, `eslint`, `next build` pass. Logo upload real Supabase par test nahi hua.

---

## Step 9: Atke hue claims ka ilaaj

### Masla kya tha
Agar AI wali request beech mein mar jaye (timeout, server crash, naya deploy), to woh na "done" likhti hai na "failed". Claim hamesha `processing` par atak jata tha aur har button "Already running" deta tha. Pehle haath se database mein status badalna parta tha.

### Kya banaya
- Har run shuru hote waqt `pipeline_steps.created_at` mein **shuru ka waqt** likhta hai (upsert pehle purana waqt rehne deta tha).
- Routes ab claim ke status par nahi, balke steps par dekhte hain: "running" step agar **6 minute se kam purana** hai to hi rokte hain (409). Is se purana atka step naye run ko nahi rokta.
- Claim page par peela note: "The last run stopped before finishing... press the button again to retry."
- Koi nayi migration nahi chahiye thi.

### Bari baatein
- **6 minute kyun:** Sab se lambi route ki hadd (`maxDuration`) 300 second hai. Us ke baad koi request zinda nahi ho sakti, to "running" ka matlab hai woh mar chuki.
- **Pure function:** `isStale` aur `hasLiveRun` (`lib/pipeline/stale.ts`) mein na database hai na AI, is liye tests se check hote hain. `now` bahar se diya ja sakta hai taake test mein waqt fix ho.
- **Is ki hadd:** Kaam ab bhi request ke andar hi hota hai. Agar Vercel ki time limit 300 s se kam hai to lambi PDF phir bhi time out hogi, bas ab atkegi nahi. Asli hal job queue hai.

### Files
| File | Kaam |
|---|---|
| `lib/pipeline/stale.ts` | "Kya yeh run waqai chal raha hai?" |
| `lib/pipeline/extract.ts`, `analyze.ts`, `photos.ts` | Shuru ka waqt likhna |
| `app/api/claims/[id]/{extract,analyze,photos}/route.ts` | Naya 409 check |
| claim page | Atke run ka note |
| `tests/stale.test.ts` | 5 tests |

### Jo test hua (mere taraf se)
`npm test` 22/22, `tsc`, `eslint`, `next build`. Asli timeout real server par nahi karwaya.
