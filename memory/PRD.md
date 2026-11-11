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