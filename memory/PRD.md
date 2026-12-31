# BLKgrid — current product state

## User requirements
- Mobile AI app with system-adaptive Apple-style UI, chat/history, model picker and settings.
- Apple sign-in, managed Google sign-in, Perplexity, image generation and imported open-source GGUF files.
- User selected **Import and organise first**, and explicitly asked for compatible downloaded models running offline on-device.
- Latest: require a personal API key for cloud models, disable cloud options without a matching key; save keys **with my account** (explicit selection).
- Remove all in-app app-logo images and sparkle effects; bolder text; login text should type/delete/cycle phrases.
- User provided Apple Icon Composer `Untitled.icon` archive and named app **BLKgrid**. Use the icon only for OS app/launch identity, not inside the UI. "Do not show the name everywhere ... very simple kind of like ChatGPT."

## Architecture
- Expo Router / React Native; installed Expo58 + RN0.88 are source of truth. Native tabs on supported iOS, regular tabs elsewhere. System theme in src/theme.ts; bolder text policy centralized.
- FastAPI + MongoDB. Feature routes /api; /health compatibility path retained.
- Config API URL via Constants.expoConfig.extra.backendUrl from app.config.js and protected EXPO_PUBLIC_BACKEND_URL environment variable.
- AuthProvider + hydrated RootNavigator with Stack.Protected; auth, prefs and local library load before mounting screens, preventing cloud requests from persisted local-only mode.
- Native tokens in SecureStore; browser preview AsyncStorage fallback. Google managed session exchange, Apple JWKS verification, guest sessions, local-only entry.
- /app/backend/server.py: authentication, owned conversations/media, streamed replies, persistent model selection, request validation and generation leases.
- model_catalog.py / providers.py: real provider identities; text SSE, Perplexity citations, Gemini images. Legacy IDs migrate without mislabelling GPT as local Llama.
- provider_keys.py: account-scoped encrypted provider keys and read-only verification. object_storage.py: private managed image storage infrastructure.
- frontend/src/local: native File API or browser IndexedDB for GGUF model files, AsyncStorage device index/chats, llama.rn native inference; never cloud fallback.
- frontend/src/chat: local/cloud conversation split, streaming/stop, authenticated images, citations, safe navigation and deletion.

## Implemented and verified
- Minimal text-first UI, no in-app Logo component/brand artwork/sparkles; BLKgrid name appears on login only. Bold typography, system-adaptive colours and 44px controls.
- Type/delete rotating login headline, reduced-motion support, stable reserved heading layout and timer cleanup.
- API key screen at Settings > Cloud API Keys. OpenAI, Anthropic, Google Gemini and Perplexity supported; secure input, add/check/replace/remove, confirmation, status and masked suffix only.
- Keys encrypted with HKDF-derived Fernet key from existing server JWT_SECRET; encrypted payload binds owner and provider. Raw key values never returned, validation inputs redacted, per-user verification throttled. Guest keys expire after 7 days; real account keys accessible from that account's sessions.
- OpenAI/Anthropic/Gemini keys checked via read-only model lists. Perplexity has no configured free validation endpoint: saved explicitly UNVERIFIED, checked on first generation. Provider billing applies to actual requests.
- **No shared/default cloud generation.** Matching personal key enforced for cloud conversation creation, model PATCH and sends. Public/no-key catalogue disabled. UI new-chat/send/model rows disabled without matching key. Removal relocks and invalidates caches.
- Local GGUF v2/v3 import/header validation, disk check on native, duplicate detection, rename, removal confirmation, model selection and local chat persistence. No weights bundled/download manager. Native runtime uses llama.rn; browser and Expo Go explicitly cannot run it.
- Conversations searchable, owner-protected, model selection saved immediately, deletion safe and no duplicate tab-stack entries. Root Keys/Chat Back safely falls back to Settings/Chats.
- Original user icon package preserved at `frontend/assets/BLKgrid.icon`, configured ios.icon. Android/splash/favicon PNG fallbacks use source gradient/layer and are in assets/images. Original iOS package untouched; native compositing handled by Apple. Script: scripts/prepare_blkgrid_icon.py.

## API additions
- GET /api/provider-keys -> provider metadata only
- PUT /api/provider-keys/{provider} -> verify (when supported), encrypt, save
- DELETE /api/provider-keys/{provider} -> delete current account's credential
- GET /api/models -> account-specific availability; unauthenticated all disabled
- PATCH /api/conversations/{id}/model -> owner/key/lease checked, persists immediately
- Existing conversation CRUD, /stream and authenticated /media/{id} retained

## Tests and honest limits
- `/app/test_reports/iteration_4.json`: final selected pytest **14/14 passed**, including live missing-key gates, real invalid-provider-key rejection, encrypted/account-bound storage, masking, input redaction, deletion/relocking, historical chat access and persistent model choice.
- Isolated test-only provider-success stubs used to test valid-key lifecycle; **no production APIs mocked**. No real personal keys supplied, so live personal-key generation remains UNVERIFIED.
- Frontend mobile BYOK lifecycle/account isolation, local file library, persistence, zero-API offline hydration, light/dark 390px/320px, typing/reduced-motion and assets passed.
- Iteration4 root-Back and accessibility findings fixed: safe Back fallback, explicit aria-selected, higher-contrast light blue/red text. Main screenshot checks verified both root Back paths and selected segment state.
- Subsequent duplicate-stack-after-delete found and fixed using dismissTo. Final screenshot flow verified exactly one Chats screen after delete; fixture model/chat removal and zero cloud API calls.
- TypeScript and JS/Python lint clean at substantive checks.
- Human Google/Apple consent, physical-device GGUF inference/filesystem/keyboard and native icon rendering still unverified. Never represent browser import tests as native inference tests.

## Open blocker
- Managed image storage `/objstore/.../init` currently returns **401**, despite earlier successful use. No main-agent secret edits; key manager returns same configured credential. Root cause not proven. Support consulted; needs infrastructure access restoration.
- Image models remain disabled if storage is not ready, even with a personal Google key. Image send preflights storage and returns503 BEFORE inserting a message or calling the paid generation provider. Text BYOK independent.
- Original image generation had passed with prior shared-key setup, but that configuration is superseded; do not claim current images work.
- Uploaded icon is bundled successfully from user artifact; additional managed-storage backup pending recovery. Source URL remains in user artifact records.

## Next work
- P0: restore managed storage authorization through secure/platform support; then verify actual private image generation with an authorized personal key.
- P1: real personal-key generation/provider billing/access tests; real Google/Apple account recovery across devices.
- P1: custom native app on iOS/Android: import real small GGUF, airplane-mode cold start, inference/stop/unload, memory pressure, keyboard and native icon check.
- P2 optional: resumable model downloads and local conversation export.

## Privacy boundaries
Local files/history live in the app sandbox, not app-level end-to-end encrypted. Cloud prompts use the selected provider and account storage. Account keys encrypted at rest but decrypted server-side when used. Guest history cannot be recovered after sign-out. Compatibility varies by GGUF model and device RAM.

## June 2026 — ChatGPT-style redesign (supersedes the tab layout above)
User asked: "Make it like ChatGPT's app and refine everything" plus: orb typing indicator, pixel-dissolve login text, more open/modern look keeping liquid glass, splash (circle + name, 1–2 s), first-open intro, post-login multiple-choice model finder with download steps + link, island-sized glass model dropdown in chat, bottom tabs replaced by a three-line side menu with History, suggestion cards, formatted answers, copy/regenerate, pill composer, dark-gray + off-white palette, simpler ChatGPT-like settings with creativity / CPU power / performance / speed sliders and a background toggle.

### Navigation now
- No tabs. `app/index.tsx` -> intro (once) -> login -> `/onboarding` (once) -> `/chat/new`.
- `app/chat/[id].tsx` is the home screen. `id=new` is an unsaved chat; the conversation (cloud or local) is created on first send inside `useConversation`. Chats are switched with `router.replace` + `n` param (remount key).
- Header: three-line GlassButton (`open-menu-button`) -> `SideMenu` (New chat, History with search/delete, Offline models, Find my model, API keys, Settings, recents, account). Centre `ModelPill` (`chat-model-picker-button`) -> glass bubble dropdown listing cloud + on-device models (locked without key). Choosing a model of the other engine inside an existing chat starts a new chat.
- Stack routes: `/settings`, `/library` (offline models, was Models tab), `/keys`, `/onboarding`.

### New/changed files
- src/theme.ts (dark gray/off-white palette, `setAppearance`, default Dark; System/Light selectable), src/state/prefs.tsx (appearance, textSize, haptics, suggestions, cpuPower, performance, speed, backgroundRun, introSeen, onboarded, recommendedId), src/haptics.ts
- src/local/tuning.ts: sliders -> llama.rn n_threads / n_gpu_layers / n_batch / n_ctx / n_predict / history; cloud `history_limit`.
- src/recommend.ts: questionnaire + 7 verified Hugging Face GGUF links (sizes checked by HEAD request).
- src/components: splash, typing-headline (pixel dissolve), markdown (own renderer), side-menu, model-pill, ui (Orb, GlassButton, ScreenHeader).
- src/chat: use-conversation (new-chat creation, regenerate, optimistic send, background stop), use-chats, message (markdown, orb, copy/regenerate).
- Backend `SendBody`: `regenerate` (replaces last assistant reply, reuses stored user message) and `history_limit` (4–40).
- Added expo-clipboard.

### Honest limits
- CPU power / performance / background toggle only affect on-device models in a native build; unverifiable in web preview / Expo Go.
- Model download is a browser link + manual import (no in-app downloader).
- Image storage 401 still open; image models stay locked.

- Side menu is now an edge-attached drawer (no floating island); History button removed, full chat history is inline in the menu scroll (search appears with 6+ chats).


## June 2026 (later) — plans, legal, encryption, downloads
- Plans: Free = built-in `blk-lite-gpt` (gpt-5-nano) + `blk-lite-gemini` (gemini-2.5-flash) via EMERGENT_LLM_KEY, 20 msgs/day (`usage` collection, `/api/plan`), slow streaming, no background, creativity/speed/engine controls locked. Premium = RevenueCat entitlement `pro` (monthly $15 w/ 1-month trial, yearly $130, lifetime $300) OR access code (`POST /api/plan/redeem`, scrypt hash in server.py; code given by owner, never stored in plaintext) -> `users.access_code`.
- Paywall `app/paywall.tsx` shows static USD prices when the store has no offerings; Subscribe explains the store is not connected. RevenueCat products are NOT provisioned yet (proxy returns "API key is inactive"). When the key works: run the RevenueCat playbook setup (entitlement `pro`, packages $rc_monthly/$rc_annual/$rc_lifetime, EXPO_PUBLIC_REVENUECAT_* keys).
- BLOCKER: EMERGENT_LLM_KEY reported inactive -> built-in models, RevenueCat provisioning, object storage, image models all fail until support reactivates it.
- BYOK keys: stored ONLY on device (SecureStore; web = vault-encrypted storage) in `src/cloud-keys.ts`; sent per request as `X-Provider-Key`; `/api/models` gets `X-Key-Providers`; `POST /api/provider-keys/{p}/check` verifies without storing; `provider_keys` collection dropped at startup. BYOK requires Premium.
- Encryption: server `vault.py` Fernet for message content, conversation title/preview (startup migration). Device `src/vault.ts` AES-256-GCM for prefs + offline chats.
- Legal: `src/terms.ts` (Terms, Privacy, Cookies, Billing/Refund, Children & Teens; company MEDIANStudos, Missouri, davoshchep@gmail.com), `/terms` gate with age question (under 13 blocked, 13-17 needs guardian name + consent), `/legal/[doc]`. Bump TERMS_VERSION on any change.
- Other: in-app model downloads (`src/local/downloads.tsx`), 11-model catalogue incl. 7B-14B, memory tiers 4/8/12/14+ GB, engine controls (threads up to 10, context, reply length, top-p, repeat penalty, keep loaded, mlock, presets), `/import` (ChatGPT/Claude/Gemini/Grok exports), `/data` (view + export), push (`backend/push.py`, `src/push.ts`, iOS only), confidentiality guard appended to system prompts.
- Requested, NOT started: AI voice (read aloud / talk), audio generation, image editing tools (needs working Emergent key + clarification).

## Later still — native chrome, weekly codes, invites
- Sub-screens use the system navigation bar via `ScreenHeader` (renders `<Stack.Screen options>`; no custom back buttons). Side menu: New chat, Models, Premium, Settings + inline history (title-only rows, long-press -> system alert to delete; web uses window.confirm). API keys / Import / Find my model / Invite / Your data are reached from Settings.
- Access codes rotate weekly (Mon 00:00 UTC) through 4 scrypt hashes in server.py (`ACCESS_CODE_HASHES`, `ACCESS_CODE_START`): week 0 = 320FREE, then BLKAIFREE99, BLKESCAPETHEAI, ARTIFICIALEXCELLIGENCE, repeat. A redeemed code keeps Premium permanently.
- Invites: `POST /api/invite` (non-guest only) -> `INV-XXXXXXXXXX`, 5 uses; redeemed through `/api/plan/redeem`; link `blkgrid://invite/<code>` (`app/invite/[token].tsx` stores `prefs.pendingInvite`, claimed by `InviteClaimer` in _layout). app.json scheme is now `blkgrid`.
- Splash: ripple rings + staggered name + tagline. Login headline cursor is the Orb; pixel dissolve stays in place.
- STILL NOT BUILT (user asked 3x): hands-free voice mode (ChatGPT-style listening screen in dark gray/off-white, plus a Settings toggle for tap-to-listen dictation), image generation + image editing, audio generation. Blocked: Emergent key inactive (STT/TTS/image all need it; object storage 401). Build first when key works: integration_expert for OpenAI STT + TTS, expo-audio recording, `/voice` screen.

## Forest-green dot, invite rules, free offline, custom models
- Dot: `assets/images/orb.png` (dark forest green #153D24 woven-fabric texture, generated with PIL) used by `Orb` everywhere; icon.png / adaptive-icon / splash-image / favicon / BLKgrid.icon asset rebuilt from it. Theme tokens `forest`, `onForest`, `forestSoft` (same in light/dark) used on the paywall.
- Splash (`src/components/splash.tsx`, every launch, SPLASH_MS 2500): name floats in -> dot drops, bounces once off the word -> lands and breaks the letters apart.
- Login cursor dot sits on the baseline.
- Purchases require Apple/Google sign-in (guests see sign-in button on paywall). Store itself still NOT connected (Emergent key inactive -> RevenueCat cannot be provisioned).
- Invites: 4 uses; only accounts with `users.access_code` (unlocked by weekly code or invite) and non-guest can create (`/api/plan` -> `can_invite`); purchasers cannot. Settings row hidden otherwise.
- Free plan offline: may download only `FREE_OFFLINE` (qwen-0.5b, llama-1b) and chat with them on the forced `saver` preset; no file import. Premium: full catalogue, import, tuning.
- Custom models (Premium): `src/custom-models.ts` (device-encrypted), UI `src/components/custom-models.tsx` on /keys; id `custom:<id>`; backend `custom_events` (OpenAI-compatible, https + public-IP check) with `SendBody.custom` + `X-Provider-Key`.
- Legal: company MEDIANstudios, app@median-studios.com, no state named. TERMS_VERSION 2026-06e.

## PayPal + splash v3
- PayPal (web + Android only, Lifetime $300 one-time): `backend/paypal.py` (Orders v2 via httpx; env PAYPAL_CLIENT_ID, PAYPAL_SECRET, optional PAYPAL_MODE=live, default sandbox). `/api/paypal/config|order|return|cancel`; server captures + verifies amount/currency, sets `users.lifetime` (premium, does NOT grant invites). Paywall button `paywall-paypal` shows when Lifetime selected, non-guest, not iOS, keys set. Keys requested from user via secrets card.
- Splash: `mode` full (name + long dot fall + one bounce + fade) until `prefs.signedInBefore`, afterwards `ball` only. No letter explosion. Dot 42px, colour #26683E.
- Login headline: deleted letters vanish instantly, pixels only.
- Attachments (`src/chat/attachments.ts`, + button `chat-attach-button` in composer): pictures (expo-image-picker, base64, max 2, cloud chat models only, sent as `SendBody.images`, NOT stored; message text gets "[Picture attached: name]") and text files (<=200KB, pasted into the message; works offline). No PDFs/Word. Object storage still down so pictures are not kept in history.
- RevenueCat STILL not provisioned (proxy says Emergent key inactive, re-checked repeatedly). Paywall message "Purchases aren't switched on yet" is the expected state until then.

## Voice, read aloud, picture generation + editing (own OpenAI key, Premium only)
User chose: build all three, powered by the user's OWN OpenAI key (not the Emergent key), subscribers only.
- Backend `media.py`: `POST /api/voice/transcribe` (multipart `file`, form `premium`; gpt-4o-transcribe) and `POST /api/voice/speech` (`{text, voice: alloy|ash|coral|sage, premium}` -> mp3; gpt-4o-mini-tts). Both need bearer auth + Premium + `X-Provider-Key` (OpenAI). Nothing stored.
- Pictures: catalogue model `gpt-image` (OpenAI gpt-image-1, kind image). `providers.openai_image_events` calls /images/generations, or /images/edits when `SendBody.images` is present. The picture is returned in the SSE `image` event as `{image_id: "device:<uuid>", data: <base64 jpeg>}` and is NOT stored on the server (managed object storage is still 401, and is no longer needed for this model; Nano Banana models still need it).
- Frontend: `src/chat/device-images.ts` (AES-encrypted, native file in documents/pictures, web IndexedDB), `message.tsx` `DeviceImage` + Edit button (puts the picture in the composer as an attachment; next message edits it) + Read aloud button, `src/voice/speech.ts` (transcribe/speak with expo-audio), `src/voice/voice-mode.tsx` (full-screen voice conversation: permission explanation -> listening -> thinking -> speaking -> listening; pause detection from microphone level when hands-free is on), composer `chat-voice-button`, Settings > Voice (speaking voice, "Send when I stop talking"). prefs: `voice`, `handsFree`. app.json: expo-audio plugin + RECORD_AUDIO.
- Voice mode uses the chat's current model for the answer (any model, including offline); only speech-to-text and text-to-speech use OpenAI.
- NOT verified live: no real OpenAI key was available, so real transcription, speech and picture output are untested; gating, error paths and UI are tested. Microphone recording needs a real device/browser mic.
- Device pictures do not sync to other devices and are not deleted with the conversation.

## iOS build fix (provisioning profile)
- EAS iOS archive failed: profile lacks Extended Virtual Addressing / Increased Memory Limit. Cause: llama.rn plugin `enableEntitlements: true` in app.json. Set to `false` so the build signs with the platform-generated profile.
- Trade-off: without those entitlements iOS gives the app less memory, so large offline models may fail to load or be closed by iOS. To restore: enable both capabilities on the App ID in the Apple Developer portal, re-provision signing, then set `enableEntitlements: true` again.
- Deployment check also flagged (not changed): `db.provider_keys.drop()` in `startup_tasks()` (intentional privacy cleanup), no in-app account deletion, RevenueCat keys missing.

## App Store review fixes
- Account deletion: `backend/account.py` `POST /api/account/delete` (body optional `apple_identity_token`, `apple_authorization_code`). Erases user, sessions, conversations, messages, media records, usage, attempts, invites. Apple users: iOS app re-confirms with Apple, server exchanges the code and calls Apple `/auth/revoke`; needs env `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (not set => `apple_revoked: false`, app tells user to remove it in iPhone Settings). Settings > Delete account (`delete-account-button`, `delete-account-sheet`, `confirm-delete-account`, `delete-account-finish`).
  - Not erased: files already in managed object storage (no delete call in the playbook; records are removed so they are unreachable), push tokens held by the push relay (no unregister endpoint; nothing is sent once the user is gone), PayPal order records.
- iOS only: access-code field, invite screen, invite link claiming hidden; paywall shows only App Store plans/prices (`paywall-unavailable` notice when none); server guests may buy; PayPal + access-code text removed from legal docs (sections renumbered).
- RevenueCat: only the current platform's key is required now (`EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` / `_TEST_` / `_ANDROID_`).
- AI sharing consent sheet before first cloud message or voice (`ai-consent-sheet`, `ai-consent-agree`; pref `aiConsent`).
- Report answer (`report-message-<id>`, mailto) and Settings > Contact support (`settings-contact`).
- app.json: `ios.config.usesNonExemptEncryption: false`, `ios.privacyManifests`.
- Keys saved: APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY (Apple accepted the client secret: token endpoint returned invalid_grant for a bogus code, not invalid_client; key is normalised to PEM in account.py). EXPO_PUBLIC_REVENUECAT_TEST_API_KEY ok.
- OPEN: EXPO_PUBLIC_REVENUECAT_IOS_API_KEY currently holds a Test Store key (prefix `test_`), not the App Store key (`appl_`). User skipped replacing it. Real iOS purchases will not work until it is replaced via secrets_request and the app is redeployed + rebuilt.

## TestFlight launch crash + paywall (Nov 21)
- Crash 1.0.1 (103): dyld "Symbol not found ... EventEmitter.eventRuntime", ExpoFileSystem prebuilt (58.0.13) built against a newer ExpoModulesCore than installed 58.0.24. Fix: pinned `expo-file-system` to 58.0.11 (exact). Verified by comparing prebuilt binaries' imported symbols against core exports (/tmp script; 0 missing for file-system, font, image). DO NOT bump expo-file-system above 58.0.11 without bumping expo/expo-modules-core (>=58.0.27) together. Not verified on device.
- subscription.tsx: release native builds skip RevenueCat configure when the key is a Test Store key (`test_`), to avoid the SDK stopping the app. EXPO_PUBLIC_REVENUECAT_IOS_API_KEY still holds a test key => purchases off on iPhone until replaced.
- User decision (overrides review fix): code field is back on iPhone, labelled "promo code" (same codes, same `/api/plan/redeem`, weekly rotation unchanged: 320FREE valid until Mon Nov 23 2026 UTC, then BLKAIFREE99...). Paywall shows listed prices again when the store sends none. Invites remain hidden on iPhone. Apple 3.1.1 rejection risk was flagged to the user.
- Emergent key still "not active" after user's recharge (checked Nov 21).
- Promo code: `320FREE` (ACCESS_CODE_HASHES[0]) is now ALWAYS valid; the weekly code is accepted as well. Error text: "That promo code isn't valid."

## Offline voice (Nov 27) — built, NOT verified on a device
User asked: voice usable with only local models (no OpenAI key). Choices: hearing = BOTH (chat model listens itself via its audio file, else small listening model); speaking = imported voice model. Still Premium only.
- New deps: `whisper.rn` 0.7.4 (native, new pod; its framework links only system frameworks), `buffer` (needed by whisper.rn JS). iOS JS bundle verified with `expo export:embed`. Native compile + runtime NOT verified.
- `src/voice/offline.ts` (+ `.web.ts` stub): `listenOffline` (whisper.rn), `speakOffline` (llama.rn TTS: separate context + `initVocoder`, sentence pieces -> WAV -> expo-audio), `releaseOfflineVoice`, flags `canHearWithModel`, `canHearWithListeningModel` (iOS only: needs WAV recording), `canSpeakOffline`.
- `src/local/runtime.ts`: `ensureLoaded`, `localListen(model, audioFile, wavUri, tuning)` (initMultimodal + `input_audio` transcription prompt).
- `src/local/library.tsx`: `voice` parts `{listen, audio, voice, vocoder}` + `setVoicePart`. `model-files`: `listening` flag (.bin, GGML magic) on import/download.
- `app/voice.tsx` (Settings > Voice > Offline voice, or the "Set up voice" sheet): download listening model (whisper base q5_1, 60 MB), download a voice (OuteTTS 1.0 0.6B Q4_K_M + codec q4_k_m, 446 MB, BricksDisplay repo), import/replace/remove per slot.
- `voice-mode.tsx` is engine-agnostic (`engines: {hear, speak|null, hearsOnline}`); iPhone records 16 kHz mono WAV (also sent to OpenAI as wav). Chat screen `voiceEngines()`: offline chat prefers phone models, cloud chat prefers OpenAI key; falls back to the other; no hearing -> `voice-key-sheet` (now "Set up voice"); no speaking -> text reply only. Voice button + Read aloud now also shown in on-device-only mode.
- Known limits: Android cannot listen offline; voice model + chat model + listening model share memory (memory entitlements are off); llama.rn TTS is marked experimental upstream; voice models needing a phonemizer or a reference voice are refused with a message.
- User skipped both keys again: EXPO_PUBLIC_REVENUECAT_IOS_API_KEY still a Test Store key; no TEST_OPENAI_API_KEY, so real OpenAI voice/picture output still untested.

## Nov 27 (later) — sign-in fixes, in progress
User reports on TestFlight + Expo Go (production): Google sign-in opens browser then error; Apple errors after confirming; offline model download closes the app; wants phone (Emergent Clerk, chosen) + email/password sign-in; rename built-in models to GPT Mini / Gemini Flash; all promo codes should work: 320FREE, BLKAIFREE99, BLKESCAPETHEAI, ARTIFICIALEXCELLIGENCE (now all always valid).
Fixes: Google returns via https `GET /api/auth/return?to=<app url>` bounce page; Apple audiences always include bundle id + host.exp.Exponent; native downloads use expo-file-system/legacy createDownloadResumable. None verified on device.
Clerk phone: playbook says wrap whole app in ClerkAuthProvider; deliberately wrapping ONLY the phone screen so offline mode never waits on the network. Clerk session is exchanged at `POST /api/auth/clerk` for the app's own session token.

## Nov 27 (latest batch) — built, lint/tsc clean, backend curl-tested; UI smoke test + device test PENDING
- Email + password sign-in: `POST /api/auth/email` (creates account on first use, bcrypt, 10 tries/hour). Login screen: `email-sign-in-button`, `email-input`, `password-input`, `email-submit`. No password reset yet (no email service).
- Phone sign-in (Emergent Clerk) BLOCKED: provisioning returns 401 "API key is inactive" (same inactive Emergent key). Clerk code removed again; redo from the playbook once the key is active.
- Google sign-in on phones now returns through `GET /api/auth/return?to=<app url>` (https bounce page). Apple audiences hardcoded to include bundle id + host.exp.Exponent. Neither verified on device.
- Built-in models renamed GPT Mini / Gemini Flash. All four promo codes always valid: 320FREE, BLKAIFREE99, BLKESCAPETHEAI, ARTIFICIALEXCELLIGENCE.
- Offline model downloads use `expo-file-system/legacy` createDownloadResumable (crash cause unconfirmed).
- Attachments: up to 20 pictures (resized on phone to 1024px JPEG via expo-image-manipulator 58.0.15 — 58.0.16 FAILS the prebuilt symbol check), 24 items; files up to 10 GB accepted but only first 200 KB is read; zip/archives refused. Backend `images` max 20.
- `/app/scripts/check_ios_prebuilts.py`: run after ANY expo package add/update; must print TOTAL MISSING 0 or the iPhone app closes at launch.
- Offline launch: last signed-in user (`cached_user`) and last plan (`plan_<uid>`) are kept on the phone; a network failure at launch keeps the session and Premium.
- UI: all screens + sheets fade (no slide), sheet handle removed, darker backdrop; left-edge swipe opens the chat side menu (`menu-edge`); intro first page shows an animated preview (`intro-demo`, sample conversations, not a video).
- Voice: pause 0.9 s, faster transcription model, explicit NSMicrophoneUsageDescription, request failure no longer shows "Open Settings".
- NOT done from the user's list: terms screen redesign, pay/login visual redesign, "Emergent iPhone simulator" (no such tool here).
- NEW request: connections to other apps, web browsing for all models incl. offline, built-in browser with account login ("Vovo" account unclear).

## Current approved work — browsing and website connections
- User answered: **Web search plus a built-in browser**; **A search service with your own key; Free built-in search**; **Sign in to sites in the built-in browser; Direct links to specific services**. Service names/"Vovo" skipped: generic browser and user-saved links, no invented provider connection or OAuth integration.
- No browsing code implemented yet. Existing react-native-webview 14.0.1 and expo-web-browser 58.0.6 already installed. Preserve all existing auth/model/native dependency work.
- Plan: native browser with address/search field, safe HTTPS navigation, navigation/loading/error controls, open in default browser for sites that disallow embedded sign-in; saved custom website links; explicit opt-in sharing of bounded web context into either cloud chat or on-device GGUF chat. Never read other browsers' sessions, send cookies/passwords to models, or let page instructions execute actions. Local inference remains local; online search/page requests require network and a clear disclosure. Web preview uses honest external-browser fallback (no fake WebView).
- Optional keyed service selected by agent: Brave Search. Loaded integration-research + llm skills; integration_research completed for Brave in this job. Endpoint `GET https://api.search.brave.com/res/v1/web/search`, header `X-Subscription-Token`, server-only secret `BRAVE_SEARCH_API_KEY`, params q/count/safesearch=strict/text_decorations=false/result_filter=web. Bounded timeout; map auth/rate/upstream errors to safe UI messages. No provider key in app or logs. Auth/rate limits required on paid gateway.
- Brave research warns standard search-result storage restrictions: keep result snippets transient (not Mongo/history/analytics); confirm prompt-time grounding rights or use appropriate documented context endpoint before feeding API results to models. Sources: https://api-dashboard.search.brave.com/documentation/services/web-search and https://api-dashboard.search.brave.com/documentation/resources/terms-of-service . Research is unverified, check official docs if needed, do not blindly copy example (its raw error codes/public paid endpoint are unsuitable).
- Free full search: normal user-initiated search-engine page in browser, no unofficial scraping API. DuckDuckGo Instant Answers is NOT full search; do not mislabel it. Explicit user-selected page/context sharing can support local models without a paid search key.
- secrets_list confirms BRAVE_SEARCH_API_KEY is missing. Next: collect optional key using secure card before implementing Brave; if skipped, build complete free browser/search/link + explicit context-sharing path and show optional keyed search as unavailable. No new LLM/key integration required for existing chat adapters.

### Browser implementation (current batch; verification in progress)
- User skipped the optional Brave key. No Brave API gateway, scraping service, or automatic AI web search added. Free DuckDuckGo search opens as a real website in the native browser. Websites receive typed searches/visits; first-use disclosure gates navigation. Source links also open the browser.
- `/browser`, `src/browser/*`: private react-native-webview sessions, safe HTTPS addresses, back/forward/reload/home/end-session, default-browser escape hatch, loading/errors/process-termination UI. Some providers disallow embedded sign-in; no promises of universal sign-in or syncing other browsers. Web preview uses explicit external-tab fallback and manual excerpt paste, not an iframe pretending to be native.
- Editable/deletable saved website shortcuts (30 max, account-scoped encrypted device storage). No preselected services or invented Vovo connection. URL query strings/fragments stripped from saved links and shared source addresses. No passwords/cookies/credentials stored in shortcuts.
- User-triggered native extraction is bounded to 4,000 chars, excludes forms/input values, hidden nodes and frames; refuses password/OTP pages. Pending message nonce + matching URL required; no page can send unsolicited text into chat. Review sheet lets user edit/cancel and describes local vs cloud handling. Manual paste works in preview/native as fallback. Website content is untrusted; no autonomous browsing/actions.
- `WebDraftProvider` transfers approved excerpt in memory back to the original chat; no page text in route params/storage. Chat attachment can be removed before send. `backend/web_context.py`, `SendBody.web_context`, and useConversation add bounded reference context only to the current inference call; raw excerpt not saved. User messages record `web_context_used`; replies retain source URLs. Regenerate uses in-memory excerpt, otherwise asks user to reattach. Local inference remains llama.rn, never switches to cloud.
- Menu, Settings, composer and attachment sheet expose browsing. Source chips open in-app browser. Legal text/first-use sharing disclosures updated; TERMS_VERSION 2026-06i.
- No dependencies changed. TypeScript + JS/Python lints pass. Screenshot smoke (390x844) passed intro/terms/offline-entry/chat -> browser home. Testing agent next; real iPhone WebView/sign-in and GGUF inference cannot be verified in browser preview. Known pre-existing managed LLM/storage/phone-auth and RevenueCat live key blockers remain unchanged.

## Current approved expansion — iPhone reliability, offline access, native refinement, memory
- User repeated broad request: swipe chat edge opens menu with history/settings; fix microphone Settings missing; faster speaking/listening; fix image/file picker errors; max20 pictures; **15 GB per file**; Apple HIG/native look, darker, fade not spring/pop, no sheet handles/scrollbars; easier terms/pay/login; offline launch and verified Premium; automatic useful memory. User chose **Remember useful details automatically** (no per-item confirmation), and supplied exact error: `Calling the 'getDocumentAsync' function has failed → Caused by: Different document picking in progress. Await other document picking first`.
- Skills loaded: auth (existing custom-login/Google/Apple recipes), object-storage (managed upload recipe), payments (RevenueCat existing SDK), llm. Official Apple HIG fetched; design blueprint is `/app/design_guidelines.json`. No new managed service setup or provider changes; existing storage401/live-store key blockers not papered over. No actual iPhone simulator available in this Linux workspace: native behavior must not be claimed verified from preview.
- Troubleshooter found definitive iOS bug: expo-image-picker's previous `microphonePermission:false` adds a final runOnce mod that DELETED `NSMicrophoneUsageDescription` after expo-audio set it. Changed to a positive usage description. **`npx expo config --type introspect --json` verified resulting microphone='Talk to your AI out loud'. A new native build is required.**
- Picker fix: `src/utils/pickers.ts` global exclusive lock across chat/photos/models/voice/chat imports. Chat queues picker launch until attachment Modal's iOS `onDismiss`; Android/web safe deferred dismissal. Busy UI/ref guards block double taps. `app/import.tsx` marks busy before native picker opens. Removed eager cache-copy in text selection; iOS expo-picker still uses asCopy:true internally (not patched), so very large documents can need temporary disk space. Native stale picker errors receive actionable text, not silent data loss.
- Attachments: accepts TEXT selection <=15 GiB each, rejects ZIP and binary text, bounded200KB read, composes **<=12000 total characters** across files+prompt+picture labels (fixed prior200KB->422 failure). Up to20 images selected, resized sequentially and bounded1MB base64 each. **This is NOT full15GB cloud upload/storage; only supported text excerpts and compressed photos are sent.** UI/legal explicitly say so. No fake resumable storage or claim of whole-file analysis. PDFs/Word remain unsupported in this text picker; whole-file uploads still require functional resumable storage. No dependencies changed.
- Offline auth: new `src/auth/session-cache.ts` encrypts profile snapshot bound to token SHA256. Cached account renders without waiting for network; verification aborts after4.5s; 401 invalidates, network/timeout/5xx preserve cached on-device access. AppState retries on foreground. `offlineSession` stops cloud queries; new chat uses downloaded local model. Signout clears cached identity; explicit on-device mode clears account binding. Existing custom sign-in remains (not migrated to Clerk).
- Premium: `src/entitlement-cache.ts` persists only real RevenueCat SDK-provided entitlement snapshots per user, honors recorded expiry. SDK binding compares actual getAppUserID, not originalAppUserId alias, and avoids unnecessary same-user logIn. Purchases/restores require online identity. Server promo/lifetime cache is encrypted; no new grants. Snapshot/revocation edge cases need regression tests.
- Voice: new `/microphone` screen reachable in Settings without subscription/key/model, honest host/ExpoGo guidance and foreground recheck; voice permission logic relies on canAskAgain, checks before record, removes arbitrary two-denial rule. Speaking speed1/1.15/1.3/1.5 and pause550/900/1400ms settings, default1.15 and550ms. Cloud TTS first short phrase + one-ahead chunk preparation; playback errors/cancellation handled. Local voice **never silently falls back to cloud**. Native microphone, latency/audio and GGUF runtime still device-only verification.
- Memory: new `src/memory/{rules,context,chat-control}` + `/memory`, wrapped under AuthProvider; encrypted/account-scoped/device-only. End-users opt in once via Automatic memory toggle, then clear preferences/projects from their OWN typed statements are learned automatically following successful replies—no per-item approval. Conservative deterministic on-device extraction (not extra AI calls or model retraining); excludes credentials/likely sensitive traits, no webpage/file/assistant mining. Max60 editable/deletable memories; disable stops collection/use, forgetall disables/deletes list. Selected recent memories (<=2500 chars) sent transiently in cloud `memory_context` or local system prompt, guarded as untrusted context, never stored server-side. Empty/credentials/size checks and account-switch isolation need tests. User-visible note clarifies cloud sharing and no model training.
- UI: theme near-black, new installs default dark; existing appearance preferences preserved. Removed blanket bold promotion. Side drawer nativefade with edge swipe-open and left swipe-close, keeps all history/settings. Model menu spring/scale replaced withfade, no scroll indicators; sheet nohandle. Native SF Symbols/system headers retained. Terms simplified summary+expandablefullsections, prominent age/guardian/checkbox still enforced. Login static native type and visible no-internet mode. Paywall always shows labeledUSDfallback but purchase disabled without actualstoreproduct/identity; removed unverified free-trial promise; account sign-in required for guestpurchases. Legal version2026-06j.
- Validation so far: TypeScript passes; generated iOS microphone config verified. Tool JS/Python lints pass. Full `yarn eslint app src` now has only pre-existing ReactCompiler lint issues in _layout, import, voice IDs, GeneratedImage, typing-headline, local/downloads + a few import/unused warnings. No new memory/browser/session/voice-mode/subscription errors. Do not blanket-disable rules. Browser-specific test files iteration12 exist but no final iteration12 report (user paused work before test completion); inspect before claiming pass.
- NEXT P0: screenshot current UI; run testing agent for reliability/memory/offline/browsing regression (all changes currently unverified beyond static/config checks); fix all reported bugs, especially ownership/entitlement/session cancellation/attachment races. Native iPhone TestFlight QA and real provider/store tests remain outstanding.
