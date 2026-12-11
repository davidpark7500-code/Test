# Away

A shared, always-on iPad that rings for the household's calls while everyone's phones charge in another room.

## What it can and can't do (read this first)

iOS does not let any app take calls or texts sent to someone's existing cell number. Away works around that with a **shared cloud phone number** from a telephony provider (Twilio today; the code isn't tied to it, see [Providers and alternatives](docs/providers.md)):

- **Calls**: each person turns on *conditional call forwarding* on their own cell ("forward if no answer" and "forward if unreachable") to the house number. If their phone isn't answered, the call goes to the house number and rings the iPad. Their phone still rings first, for the carrier's no-answer delay (usually 15-30 seconds).
- **Texts**: texts sent to a person's cell number **still go only to their phone**. Away can't receive them. Away has its own inbox for texts sent to the house number (milestone 4).
- **Voicemail**: if nobody answers the iPad, the caller gets the house voicemail, not the person's carrier voicemail.
- **Who was it for?** Away shows whose phone forwarded the call when the carrier passes that information (e.g. Twilio's `ForwardedFrom`). US carriers don't always send it. When it's missing the call shows as "House number". See *Reliable attribution* below.

## Repository layout

```
away/
  server/   Node + TypeScript. Issues voice credentials, answers call webhooks, stores call log & voicemail metadata.
    src/telephony/       provider adapters (twilio.ts) behind one TelephonyProvider interface
  ios/      SwiftUI iPad app (iOS 17+). CallKit + PushKit. Project generated with XcodeGen.
    Away/Services/Voice/ CallManager (provider-neutral) + TwilioVoiceProvider behind a VoiceProvider protocol
  docs/     providers.md: provider comparison and no-code alternatives
```

All provider credentials live in `server/.env`. The iPad holds only a device token issued at pairing, which it uses to fetch 12-hour voice credentials from the server. The server tells the iPad which provider is active, so switching providers needs no app settings.

## Households of 1 to 6 people

Away assumes everyone has their own iPhone, Apple ID and cell number, on any mix of carriers.

- **Apple's built-in relay doesn't cover this.** Calls on Other Devices and Text Message Forwarding only work for the one Apple ID signed in on the iPad. That's why Away uses a shared cloud number.
- **Each person sets up forwarding on their own phone once.** Up to 6 members; every number in the household must be distinct (the server rejects duplicates).
- **One call at a time.** If a second call arrives while the iPad is ringing or on a call, that caller goes straight to voicemail, attributed to the right person, and it shows in the call log.
- **Attribution with several people:** if the forwarding test shows your carriers don't pass `ForwardedFrom`, give each person a dedicated number (about $1-1.15/month each, so up to about $7/month for 6). `npm run twilio:configure` points every dedicated number at the server. You can mix: dedicated numbers only for the people whose carrier drops the information.
- **Carrier mix:** AT&T, T-Mobile and Verizon codes are below. Prepaid and MVNO carriers (Mint, Visible, Cricket, Google Fi, US Mobile...) vary, and some may not offer conditional forwarding at all. [Likely] Onboarding (milestone 5) will include a per-person test call that confirms forwarding works before relying on it.

## Not locked to Twilio

Twilio is the first provider, not the only one. See [docs/providers.md](docs/providers.md) for the comparison (Telnyx, Plivo, Vonage, SignalWire) and the no-code alternatives worth trying first (Apple's built-in relay, Quo, Google Voice, Ooma). The shared number can be ported between providers.

## Milestones

| # | Milestone | Status |
|---|---|---|
| 1 | Project skeleton + Twilio token server | Done |
| 2 | Inbound call ringing on the iPad (CallKit + VoIP push), voicemail fallback | Done (needs testing on a real iPad) |
| 3 | Outbound calls from the iPad on the house number | Not started |
| 4 | SMS/MMS inbox for the house number | Not started |
| 5 | Onboarding: members, number provisioning, carrier forwarding guides, test call/text | Not started |
| 6 | Home Mode screen, Do Not Disturb, favorites | Not started |

---

## Setup

### What you need

| Thing | Cost | Why |
|---|---|---|
| Twilio account (upgraded from trial), the current provider | Pay as you go. A US local number is about $1.15/month; inbound calls to the app and voicemail recording/transcription are billed per minute | The house number, calls, voicemail |
| Apple Developer Program | $99/year | **Required.** VoIP push notifications (how the iPad rings when the app is in the background) only work with a paid account |
| A Mac with Xcode 16+ and [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`) | Free | Building the app |
| A physical iPad on iPadOS 17+ | n/a | VoIP push and CallKit don't work in the Simulator |
| [ngrok](https://ngrok.com) free account | Free | Lets Twilio reach the server on your computer during development |
| Node.js 20+ | Free | Server |

A Twilio **trial** account works for a first smoke test, but callers hear a trial announcement and only verified numbers can call in. Upgrade before real use.

### 1. Twilio

1. **Buy the house number**: Console → Phone Numbers → Buy a number. Country US, capabilities **Voice** and **SMS**. Copy it in E.164 form (`+15551234567`).
2. **Create an API key**: Console → Account → API keys & tokens → Create API key (Standard). Save the SID (`SK…`) and secret (shown once).
3. Copy your **Account SID** (`AC…`) and **Auth Token** from the Console dashboard. The auth token is used only to check that webhooks really come from Twilio.
4. **Push credential** (needs the Apple steps in section 3 first):
   1. In the Apple Developer portal, create a **VoIP Services Certificate** for your app's bundle ID, download it, double-click to add it to Keychain, then export it as `cert.p12`.
   2. Convert it:
      ```bash
      openssl pkcs12 -in cert.p12 -nokeys -out cert.pem -nodes -legacy
      openssl pkcs12 -in cert.p12 -nocerts -out key.pem -nodes -legacy
      openssl rsa -in key.pem -out key.pem
      ```
   3. Console → Voice → Manage → Credentials → Push Credentials → Create. Type **APN**, paste `cert.pem` and `key.pem`, and tick **Sandbox** (builds run from Xcode use the sandbox). Save the `CR…` SID.
5. **TwiML App**: needed for outgoing calls in milestone 3; you can skip it for now.

### 2. Server

```bash
cd away/server
npm install
cp .env.example .env      # then fill it in
```

Start ngrok in another terminal and put its https URL in `PUBLIC_BASE_URL`:

```bash
ngrok http 3000
# Forwarding  https://abcd-1234.ngrok-free.app -> http://localhost:3000
```

Tip: claim the free static domain in the ngrok dashboard (`ngrok http --url=your-name.ngrok-free.app 3000`), so the URL doesn't change every restart. Otherwise re-run `twilio:configure` each time it changes.

```bash
npm run dev                # starts the server and prints any missing config
npm run twilio:configure   # points the number's "A call comes in" webhook at PUBLIC_BASE_URL/webhooks/voice/inbound
npm run twilio:check       # checks credentials, number, webhook and push credential without spending money
npm test                   # unit + webhook tests, no Twilio account needed
```

To set the webhook by hand: Console → Phone Numbers → your number → Voice configuration → *A call comes in* → Webhook, `https://<your-ngrok>/webhooks/voice/inbound`, HTTP POST.

Add household members (the in-app version comes in milestone 5):

```bash
npm run member -- add "Samantha" +15551110000 --carrier verizon
npm run member -- add "David" +15552220000 --carrier att
npm run member -- list
```

### 3. iPad app

1. In the [Apple Developer portal](https://developer.apple.com/account/resources/identifiers/list), register an App ID (e.g. `com.yourname.away`) with **Push Notifications** enabled. Then create the VoIP certificate in section 1.4.
2. Edit `ios/Away/Config/Signing.xcconfig`: set `DEVELOPMENT_TEAM` to your Team ID and `PRODUCT_BUNDLE_IDENTIFIER` to that App ID.
3. Generate and open the project:
   ```bash
   cd away/ios
   xcodegen generate
   open Away.xcodeproj
   ```
   Xcode fetches the Twilio Voice SDK through Swift Package Manager on first open.
4. Plug in the iPad, select it as the run destination, and Run.
5. On the iPad, allow microphone access when asked.
6. Pair: run `npm run pair` in `server/`, then enter your ngrok URL and the 6-digit code on the iPad. The left panel should turn green: **Ready for calls**.

---

## Testing milestone 2

1. With the iPad showing **Ready for calls**, call the house number from any phone. The iPad shows a full-screen ring with the caller's number and **House number**. Answer and talk; the iPad uses its loudspeaker.
2. Lock the iPad or switch to another app and call again. It should ring with the system call screen (that's the VoIP push + CallKit path, the one that matters for a kitchen iPad).
3. Let it ring out. After `RING_TIMEOUT_SECONDS` (default 20) the caller hears the voicemail greeting, including the notice that the message will be recorded. The call shows in Recent calls as voicemail. Voicemail playback in the app arrives with a later milestone; the server already stores it at `GET /api/voicemails`.
4. Tap **Decline** on a ringing call. The caller goes straight to voicemail.
5. **Forwarding test**: on one member's cell, set *forward if no answer* to the house number (codes below), then call that cell from another phone and don't pick up. After the cell's ring delay the iPad rings. If the carrier passes the forwarding info it says **For Samantha**; if it says **House number**, your carrier didn't send `ForwardedFrom` (check the server log line `[voice] inbound … forwardedFrom=…`).

Temporary forwarding codes for the test (the guided version comes in milestone 5; dial on the member's phone, replace `5550001111` with the house number):

| Carrier | Forward if no answer | Forward if unreachable | Turn off |
|---|---|---|---|
| AT&T | `**61*15550001111**20#` (the `20` is seconds of ringing first, 5-30) | `**62*15550001111#` | `##61#`, `##62#` |
| T-Mobile | `**61*15550001111**20#` (same ring-time rule) | `**62*15550001111#` | `##61#`, `##62#` |
| Verizon | `*71` + `5550001111` (covers busy and no answer) | covered by `*71` | `*73` |

Codes vary by plan; check with your carrier if one doesn't confirm. While forwarding is on, unanswered calls go to the house voicemail instead of the person's carrier voicemail.

## Reliable attribution

If `ForwardedFrom` turns out to be missing on your carriers, the reliable fix is **one extra Twilio number per member**: each person forwards to their own number, and the server knows whose call it is from which number was dialed. It costs about $1-1.15/month per number, depending on provider. The server already supports it (`npm run member -- add "Samantha" +1555… --dedicated +1555…`, then point that number's webhook at the same URL). Away won't buy extra numbers without asking.

## Privacy

- Calls are never recorded. Only voicemail is recorded, and only after the ring timeout and a spoken notice to the caller.
- Provider recording URLs never reach the iPad; it plays voicemail through the server, which fetches it with server-side credentials.
- Every provider webhook is checked against the provider's signature; unsigned requests get a 403.
- Pairing codes are single-use, expire after 10 minutes, and are rate limited. Device tokens are stored hashed on the server and in the iPad's Keychain.

## Hosting

For development everything runs on your computer with ngrok, and data lives in a local SQLite file (`server/data/away.db`). For always-on use the server needs a host and a hosted database; the code uses libSQL, so a hosted libSQL database works without code changes. Which host and database to use is still open: nothing paid will be added without asking.
