# Phone providers and alternatives

Researched December 2026. Prices change, so check each provider's live pricing page before committing.
Confidence tags: **[Certain]** from the provider's own docs, **[Likely]** strong inference, **[Guessing]** unverified.

## Bottom line

1. **Away is no longer tied to Twilio.** Everything provider-specific sits behind one interface on the server (`server/src/telephony/`) and one on the iPad (`ios/Away/Services/Voice/`). Adding a provider means writing one adapter file on each side. Routes, storage, attribution, CallKit/PushKit handling and all UI are shared.
2. **The phone number isn't locked in either.** US numbers can be ported between providers, so the house number can move with you. [Likely]
3. **Price doesn't decide this.** At household volume, roughly 100-300 minutes a month, every API provider below costs a few dollars a month. Pick on reliability of the iOS SDK.
4. **Recommendation:** stay on Twilio for the MVP, because its iOS SDK is the most mature and is already integrated. **Telnyx** is the best second adapter if you want to cut cost or need an alternative.
5. **Households have 1-6 people, each with their own Apple ID**, so Apple's built-in relay is out as the main solution: it only works for the one Apple ID on the iPad. The only no-code option that covers everyone is Quo (paid, about $15-19/month); Google Voice is unverified on iPad.

## A. Cloud phone APIs (what Away is built on)

All of these give you a shared number, send calls to a native iPad app through VoIP push and CallKit, and support SMS. All are bound by the same Apple rule: since the iOS 26 SDK, any app that receives a VoIP push and doesn't report a call to CallKit is terminated. Away's CallManager already handles that for every provider. [Certain]

| | Twilio (current) | Telnyx | Plivo | Vonage | SignalWire |
|---|---|---|---|---|---|
| iOS SDK with PushKit + CallKit | Yes, mature [Certain] | Yes, Swift package [Certain] | Yes, SDK v2 [Certain] | Yes [Certain] | Unclear for iOS; push certificates are set up by support ticket [Likely] |
| Server call-control language | TwiML | TeXML: TwiML-compatible, but **no `<Client>`**, so the iPad is dialed as a SIP address [Certain]; whether that rings the iOS SDK via push is unverified [Guessing] | Plivo XML | NCCO (JSON) | cXML: fully TwiML-compatible [Certain] |
| Local number | $1.15/mo [Certain] | $1.00/mo + $0.10/mo for SMS [Certain] | not researched | not researched | not researched |
| Receiving a call in the app | ~$0.0085/min inbound + $0.004/min app ≈ $0.0125/min [Likely] | $0.002/min TeXML; carrier inbound charges may apply on top [Guessing] | not researched | not researched | not researched |
| Effort to add to Away | Done | Server adapter (TeXML is close to TwiML) + iOS adapter for TelnyxRTC | Server adapter + iOS adapter | Server adapter (JSON) + iOS adapter | Server adapter nearly free; iOS side is the risk |

**Texting costs the same everywhere.** US carriers require A2P 10DLC registration for app-sent texts. For a sole-proprietor registration that's about $4.50 once for the brand, a $15 vetting fee, and $2 a month, at Twilio and Telnyx alike. [Likely] Away will ask before registering at milestone 4.

**Forwarded-from attribution is a carrier problem, not a provider problem.** Each provider can only show whose phone forwarded a call if the carrier sends that information (Diversion or History-Info headers). [Likely] Switching providers won't fix missing attribution. A dedicated number per person will, and that works with any provider.

## B. Off-the-shelf options (no code)

| Option | Cost | Rings the iPad for everyone? | Texts to real cell numbers? | Catch |
|---|---|---|---|---|
| **Apple Calls on Other Devices + Text Message Forwarding** | Free | **No.** Only the one person whose Apple Account is on the iPad, so it doesn't fit a household with several Apple IDs [Likely] | **Yes**, for that person | Same Apple Account required; Away can't see those calls or texts |
| **Quo (formerly OpenPhone)**, shared number, iPad app | ~$15-19/month per user [Likely] | Yes: forward cells to the Quo number, the same way Away works | No (house number only) | Business product: no kiosk screen, no "For Samantha" attribution. Handles text registration for you [Guessing] |
| **Google Voice** (personal) | Free | Unclear: older third-party listings say the iPad can't take normal calls, while the official app may now support Wi-Fi calling [Guessing] | No | Worth a 10-minute test before ruling it out; no attribution, no kiosk mode |
| **Ooma Telo** + a cordless phone in the kitchen | ~$80-120 device, basic service $0/month plus taxes [Likely] | Yes: forward cells to the Ooma number; any cordless handset rings | No texting | Not an iPad. Very simple, but stops when internet or power is down |

## C. Ruled out

- **A Wi-Fi or Bluetooth relay app on the phones.** iOS gives apps no access to cellular calls or SMS. [Certain]
- **A SIP softphone on the iPad + a cheap SIP trunk (e.g. VoIP.ms).** This would be the most provider-neutral option, but you'd have to run your own push gateway and SIP stack, and the main SDKs (linphone, PJSIP) are GPL or need a commercial license. Too much work for an MVP. Revisit only if the API providers disappoint.

## How to switch providers later

Server:
1. Implement `TelephonyProvider` (`server/src/telephony/types.ts`) in `server/src/telephony/<name>.ts`.
2. Add it to `createTelephonyProvider()` and to `ProviderName`.
3. Set `TELEPHONY_PROVIDER=<name>` and that provider's credentials in `.env`. Point the number's incoming-call webhook at `/webhooks/voice/inbound`.

iPad:
1. Add the provider's SDK package to `ios/project.yml`.
2. Implement `VoiceProvider` (`ios/Away/Services/Voice/VoiceProvider.swift`) in a new file and add it to `makeVoiceProvider(named:)`.
3. The app switches automatically: the server's `/api/token` response says which provider to use.

## Sources

- Telnyx iOS push setup: https://developers.telnyx.com/docs/voice/webrtc/push-notifications/ios
- Telnyx iOS SDK: https://developers.telnyx.com/docs/voice/webrtc/ios-sdk
- Telnyx TeXML/TwiML compatibility: https://developers.telnyx.com/docs/voice/programmable-voice/texml-twiml-compatibility/index
- Telnyx TeXML pricing: https://telnyx.com/pricing/texml
- Telnyx number pricing: https://telnyx.com/pricing/numbers
- Telnyx credential connections: https://developers.telnyx.com/docs/voice/webrtc/auth/credential-connections
- Telnyx sole-proprietor 10DLC: https://support.telnyx.com/en/articles/13545282-guide-to-sole-proprietor-10dlc-brand-and-campaign-registration
- Twilio US voice pricing: https://www.twilio.com/en-us/voice/pricing/us
- Twilio 10DLC fees: https://support.twilio.com/hc/en-us/articles/1260803965530
- Plivo iOS SDK: https://plivo.com/docs/sdk/ios
- Plivo iOS 13 migration (PushKit/CallKit): https://docs.plivo.com/docs/sdk/client/concepts/mobile/migration-guide-ios13
- Vonage iOS push notifications: https://developer.vonage.com/voice/voice-api/guides/in-app-calling/ios/push-notifications
- SignalWire cXML: https://signalwire.com/docs/compatibility-api/cxml
- SignalWire push notifications: https://developer.signalwire.com/sdks/browser-sdk/signalwire-client/push-notifications
- Apple forums, PushKit enforcement in the iOS 26 SDK: https://developer.apple.com/forums/thread/817976
- Vapi forum on forwarded-call headers: https://support.vapi.ai/t/33052960/retrieving-an-intermediate-phone-number-in-a-multi-number-ca
- Quo pricing: https://www.quo.com/pricing
- Google Voice (GV Connect listing): https://apps.apple.com/us/app/gv-connect/id347835665
- Ooma home phone: https://www.ooma.com/home-phone-service/
