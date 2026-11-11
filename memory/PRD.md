# Private Intelligence — PRD

An Apple-native, on-device AI chat app for iOS. UI blends Apple Intelligence
(Siri rainbow glow), Apple Music (large titles, tab bar), and Messages
(iMessage-style bubbles). In preview, the app is served from a FastAPI
backend using the Emergent universal LLM key so chats feel real end-to-end;
on a custom native build, the same chat screens are the integration point for
a real on-device engine (CoreML / llama.rn / MLC).

## Scope

- **Auth** — Sign in with Apple on iOS (native button + JWKS token
  verification on the backend). A Guest/Dev fallback for Android, web, and
  simulators without a real Apple ID.
- **Chat** — Streamed assistant responses via SSE; iMessage-style bubbles;
  compose bar with Siri-glow border while streaming; auto-scroll; typing
  indicator; persistent history per user.
- **Model picker** — Llama 3.2 1B, Phi-3 Mini, Gemma 2B plus a Custom model
  input. On-device badge vs Cloud badge. Selected model gets an animated
  rainbow Siri border.
- **Settings** — Engine toggle (on-device / cloud), temperature stepper,
  system-prompt editor, account row, Sign Out.
- **Theme** — System-adaptive. Full light + dark tokens filled from the
  design guidelines (iOS system grays, iOS blue accent).
- **Tabs** — NativeTabs on iOS 26+, classic Tabs with a BlurView tab bar on
  Android / older iOS / web.

## Backend

- FastAPI, MongoDB (users, sessions, conversations, messages).
- Apple ID token verification (JWKS cached 1h) + 7-day session tokens stored
  in `expo-secure-store`.
- `GET /api/models`, `GET/POST /api/conversations`, `POST
  /api/conversations/:id/stream` (Server-Sent Events via
  `emergentintegrations.LlmChat.stream_message`), `DELETE /api/conversations/:id`.
- The on-device engine flag is forwarded on each request; preview still
  serves responses from the cloud engine, surfaced to the UI via the
  `event: meta` SSE frame so a native build can flip the switch in one place.

## Business angle

The Siri-glow border + "Private by design" positioning is the shareable hook
(privacy-first AI). Later: paid upgrade for larger local models + custom
model marketplace.

## Known limits

- True on-device inference needs `expo prebuild` + EAS build; in Expo Go /
  preview the on-device toggle is honored in the request body but the
  response currently comes from the cloud engine (clearly labeled in
  Settings).
- Custom model entry is UI-only until a native engine is plugged in.
