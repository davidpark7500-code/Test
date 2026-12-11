# Away

A shared, always-on iPad that rings for the household's calls while everyone's phones charge in another room.

## What it can and can't do (read this first)

iOS does not let any app take calls or texts sent to someone's existing cell number. Away works around that with a **shared cloud phone number** from a telephony provider (Twilio today; the code isn't tied to it, see [Providers and alternatives](docs/providers.md)):

- **No 911.** Emergency calls are blocked on the iPad (also premium-rate and non-US/Canada numbers, to prevent toll fraud). Keep a cell phone or landline reachable for emergencies.
- **Calls**: each person turns on *conditional call forwarding* on their own cell ("forward if no answer" and "forward if unreachable") to the house number. If their phone isn't answered, the call goes to the house number and rings the iPad. Their phone still rings first, for the carrier's no-answer delay (usually 15-30 seconds).
- **Texts**: texts sent to a person's cell number **still go only to their phone**. Away can't receive them. Away has its own inbox for texts sent to the house number.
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
- **Carriers:** AT&T, Verizon and T-Mobile are supported (codes below). Other carriers are rejected for now; prepaid and MVNO carriers vary and some may not offer conditional forwarding. [Likely] Setup on the iPad has a per-person test call that confirms forwarding works.

## Not locked to Twilio

Twilio is the first provider, not the only one. See [docs/providers.md](docs/providers.md) for the comparison (Telnyx, Plivo, Vonage, SignalWire) and the no-code alternatives worth trying first (Apple's built-in relay, Quo, Google Voice, Ooma). The shared number can be ported between providers.

## Milestones

| # | Milestone | Status |
|---|---|---|
| 1 | Project skeleton + Twilio token server | Done |
| 2 | Inbound call ringing on the iPad (CallKit + VoIP push), voicemail fallback | Done (needs testing on a real iPad) |
| 3 | Outbound calls from the iPad on the house number, keypad, in-call touch-tones | Written; server tested, app not yet compiled |
| 4 | SMS/MMS inbox for the house number, spoken sender announcements | Written; server tested, app not yet compiled |
| 5 | Setup on the iPad: household, buy or enter the house number, people (1-6), per-carrier forwarding codes, live forwarding test, test text | Written; server tested, app not yet compiled |
| 6 | Home Mode screen, Do Not Disturb (schedule, "quiet for 1 hour", favorites and repeat callers ring through), contacts and favorites | Written; server tested, app not yet compiled |

"Server tested" means the automated tests in `server/test` pass against a fake Twilio. The Swift code was written without a Mac, so expect a few compile fixes on first build.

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
5. **TwiML App** (outgoing calls): `npm run twilio:configure` creates it and prints `TWILIO_TWIML_APP_SID=AP…`. Add that line to `.env` and restart the server.
6. **Texting registration (A2P 10DLC)**: US carriers filter texts from app-based numbers that aren't registered. Receiving usually works without it; sending from the iPad may be blocked until it's done. Twilio charges a one-time brand fee (about $4.50 as a sole proprietor), a campaign vetting fee (about $15) and a monthly campaign fee (about $2). Console → Messaging → Regulatory Compliance. This is optional for calls-only use.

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
npm run twilio:configure   # points voice + messaging webhooks of the house number (and dedicated numbers) at the server, sets up the TwiML App
npm run twilio:check       # checks credentials, number, webhook and push credential without spending money
npm test                   # unit + webhook tests, no Twilio account needed
```

To set the webhooks by hand (Console → Phone Numbers → your number), all HTTP POST:

| Setting | URL |
|---|---|
| Voice: A call comes in | `https://<your-ngrok>/webhooks/voice/inbound` |
| Messaging: A message comes in | `https://<your-ngrok>/webhooks/messaging/inbound` |
| TwiML App Voice URL (outgoing calls) | `https://<your-ngrok>/webhooks/voice/outbound` |

You can also leave `SHARED_PHONE_NUMBER` empty and buy the number from the iPad during setup; the app asks you to confirm the monthly cost first.

Household members are normally added on the iPad during setup. The command line works too:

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
6. Pair: run `npm run pair` in `server/`, then enter your ngrok URL and the 6-digit code on the iPad.
7. Setup runs on the iPad: household name, house number, people, forwarding codes and a forwarding test per person, texts. Allow contacts access when you add favorites (contacts stay on the iPad; only chosen favorites go to your server).
8. Home Mode shows **Ready for calls** in green when the iPad can ring.

---

## Testing milestone 2

1. With the iPad showing **Ready for calls**, call the house number from any phone. The iPad shows a full-screen ring with the caller's number and **House number**. Answer and talk; the iPad uses its loudspeaker.
2. Lock the iPad or switch to another app and call again. It should ring with the system call screen (that's the VoIP push + CallKit path, the one that matters for a kitchen iPad).
3. Let it ring out. After `RING_TIMEOUT_SECONDS` (default 20) the caller hears the voicemail greeting, including the notice that the message will be recorded. The call shows in Calls as voicemail, and the message appears in Voicemail with a transcript after a minute or so.
4. Tap **Decline** on a ringing call. The caller goes straight to voicemail.
5. **Forwarding test**: on one member's cell, turn on forwarding with the codes from `npm run member -- forwarding <name>`, then call that cell from another phone and don't pick up. After the cell's ring delay the iPad rings. If the carrier passes the forwarding info it says **For Samantha**; if it says **House number**, your carrier didn't send `ForwardedFrom` (check the server log line `[voice] inbound … forwardedFrom=…`).

## Testing milestones 3-6

1. **Outgoing call**: Keypad → dial a cell phone → green button. The other phone shows the house number. Try touch-tones on a phone menu with the in-call **Keypad** button. Dialing 911 should show a message instead of calling.
2. **Texts in**: text the house number from a cell. Texts shows it with an unread badge, Home shows the count, and the iPad says "New text from …" (turn that off in Settings → Spoken announcements). Send a photo too.
3. **Texts out**: reply from the iPad, including a photo. If it says "Not delivered" with a carrier error, that's the A2P 10DLC registration (Setup → Twilio step 6).
4. **Voicemail**: let a call ring out, leave a message, then play it from Voicemail. The transcript appears after a minute or so.
5. **Forwarding test**: Settings → person → Forwarding → **Test forwarding**. Don't answer your cell. It should pass, and say whether calls will show "For <name>". If it says the carrier didn't identify the phone, that person needs a dedicated number (see *Reliable attribution*).
6. **Do Not Disturb**: Home → tap **Ringing on** → Quiet for 1 hour. Call from a non-favorite: straight to voicemail, logged as "Quiet hours". Call twice within 3 minutes: the second call rings. Add your cell as a favorite: it rings.
7. **Who's home**: tap a person on Home to mark them away. Turn off "Ring the iPad for their calls" on a person: their forwarded calls go to voicemail.
8. **Idle return**: leave the iPad on Calls for 2 minutes; it returns to Home.

### Carrier forwarding codes

Supported carriers: **AT&T, Verizon and T-Mobile**. The server generates each person's exact codes with the house number filled in:

```bash
npm run member -- add "David" +15552220000 --carrier att      # att | verizon | tmobile
npm run member -- forwarding david --ring 15                   # prints the codes to dial on David's phone
```

The iPad shows the same guide in setup and in Settings → person → Forwarding (`GET /api/members/:id/forwarding`). For reference (house number `+1 555 000 1111`):

| | AT&T and T-Mobile | Verizon |
|---|---|---|
| Forward if no answer | `**61*15550001111**15#` (`15` = seconds your phone rings first, 5-30) | `*715550001111` (also covers busy) |
| Forward if off / no signal | `**62*15550001111#` | not documented; the test call checks it |
| Forward if on another call | `**67*15550001111#` | covered by `*71` |
| Check status | `*#61#`, `*#62#`, `*#67#` | none |
| Turn off | `##61#`, `##62#`, `##67#` | `*73` |
| Ring delay | You choose 5-30 s | Fixed, about 3-6 rings |

Things to know:
- **Confidence:** T-Mobile's codes are on T-Mobile's own page and Verizon's `*71`/`*73` are on Verizon's. AT&T doesn't publish its wireless codes, but as a GSM network it uses the same codes as T-Mobile. [Likely] The test call settles it.
- **T-Mobile:** set the three codes separately. There are reports that the combined `**004*` code can show success without working.
- **Voicemail:** while forwarding is on, missed calls go to the house voicemail instead of carrier voicemail. On AT&T and T-Mobile, voicemail is itself a forwarding setting, so turning these codes off can leave you with no voicemail until the carrier restores it (call 611).
- **Caller wait:** a caller hears your cell ring for the delay, then the iPad for `RING_TIMEOUT_SECONDS`. With AT&T at 15 s plus 20 s on the iPad, that's about 35 s before voicemail.
- **Members with a dedicated number** forward to that number instead; the guide handles it.

## When the iPad sleeps, locks or restarts

| Situation | Calls | Texts, voicemail, missed calls | Timers |
|---|---|---|---|
| Away open in front (normal kitchen use) | Away's big ring screen | Live, plus the spoken announcement | Full-screen "Timer done" |
| Away open, quiet hours, nobody touching it | Screen wakes and rings | Live; dim night clock shows counts | Wakes and rings |
| iPad locked or Away in the background | Rings with iPadOS's call screen (VoIP push + CallKit) | Lock-screen alert **only if the server has an APNs key**; otherwise nothing until Away is opened | Notification with sound |
| After a restart, before anyone unlocks it once | **Doesn't ring** [Likely]: iPadOS doesn't start Away until the first unlock | None | None |
| Wi-Fi down | Caller goes to voicemail after the ring timeout | Saved on the server, shown when Wi-Fi is back | Still work |

What Away does on its own: while it's in front, the screen never auto-locks; during quiet hours, after 5 minutes without a touch, it switches to a dim, drifting night clock and lowers the brightness (Settings → Screen).

What you set on the iPad (also listed in Away → Settings → "Set up the iPad as a kitchen phone"):

1. Keep it plugged in.
2. **Guided Access** on, with Display Auto-Lock set to Never (Settings → Accessibility → Guided Access; open Away and triple-click the top button). It ends after a restart.
3. Auto-Lock: Never (Settings → Display & Brightness), as a backup.
4. No Focus mode on the iPad, or one that allows Away. Use Away's quiet hours instead.
5. Notifications for Away allowed.
6. Automatic software updates off, so the iPad doesn't restart overnight and sit unable to ring until someone unlocks it.
7. Ringer volume up.

### Lock-screen alerts (APNs key)

Calls don't need this. Texts, voicemail and missed calls do, when Away isn't in front:

1. Apple Developer portal → Certificates, IDs & Profiles → **Keys** → + → tick *Apple Push Notifications service (APNs)* → download the `.p8` (you can only download it once).
2. In `server/.env`: `APNS_KEY_ID` (the key's ID), `APNS_TEAM_ID`, `APNS_BUNDLE_ID` (the app's bundle ID) and `APNS_KEY_PATH` (where you saved the `.p8`, outside the repo).
3. Restart the server. Away registers automatically; Settings → Lock-screen alerts shows "Server can send them: Yes".

By default the lock screen says only "New text to the house number". Settings → "Show who texted and what they said" turns on previews.

## Home screen extras

- **Weather** from the US National Weather Service: current temperature, the next two forecast periods, and **severe weather alerts** (warnings show as a colored banner). Free, no key. Set the location in setup or Settings ("Use this iPad's location"); it's stored rounded to about 1 km.
- **Kitchen timers**: several at once, full-screen "Timer done" with a big Stop button, and a notification if the iPad is locked.
- **Calendar**: today's and tomorrow's events from calendars on the iPad (for example a shared iCloud family calendar). Read on the iPad only.
- **News headlines** (off by default): NPR, BBC World, BBC US & Canada or the New York Times, from their public RSS feeds.

## Reliable attribution

If `ForwardedFrom` turns out to be missing on your carriers, the reliable fix is **one extra Twilio number per member**: each person forwards to their own number, and the server knows whose call it is from which number was dialed. It costs about $1-1.15/month per number, depending on provider. The server already supports it (`npm run member -- add "Samantha" +1555… --dedicated +1555…`, then point that number's webhook at the same URL). Away won't buy extra numbers without asking.

## Privacy

- Calls are never recorded. Only voicemail is recorded, and only after the ring timeout and a spoken notice to the caller.
- Provider recording URLs never reach the iPad; it plays voicemail through the server, which fetches it with server-side credentials.
- Every provider webhook is checked against the provider's signature; unsigned requests get a 403.
- Contacts never leave the iPad. Only the favorites you pick are sent to your server, so quiet hours can let them through.
- Spoken text announcements say only the sender's name by default. Reading the message aloud is a separate setting, off by default.
- Pairing codes are single-use, expire after 10 minutes, and are rate limited. Device tokens are stored hashed on the server and in the iPad's Keychain.

## Hosting

For development everything runs on your computer with ngrok, and data lives in a local SQLite file (`server/data/away.db`). For always-on use the server needs a host and a hosted database; the code uses libSQL, so a hosted libSQL database works without code changes. Which host and database to use is still open: nothing paid will be added without asking.
