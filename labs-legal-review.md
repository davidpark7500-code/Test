# Lab uploads in the Harbor Health app: legal review

*Prepared Dec 17, 2026 for Harbor Health & Wellness. This is a research summary to take to a healthcare attorney, not legal advice. Confidence tags: [Certain] = rule or published fact, [Likely] = strong inference, [Guessing] = needs confirmation.*

## Bottom line

Letting patients upload labs is legal. Doing it on the app's current setup is not safe, and the costs are real. And labs are not the only issue: **once real patients use the app, it holds health data whether or not it has lab uploads.** Weight logs, food logs and coach chats tied to Harbor patients are probably protected health information too. Labs just make that impossible to argue around.

The cheapest compliant path: official labs stay in Harbor's existing patient portal (OptiMantra), and the app links to it. The app already does this.

## 1. Does HIPAA apply to Harbor?

- HIPAA covers a provider only if it sends health information electronically in a HIPAA "standard transaction" (insurance claims, eligibility checks, and so on). [Certain]
- Harbor is self-pay and doesn't bill insurance, so it **may not technically be a HIPAA covered entity.** [Likely, attorney must confirm]
- But Harbor publishes a Notice of Privacy Practices and advertises a "HIPAA-compliant portal." Claiming HIPAA-level protection and then not providing it is a deception risk under the FTC Act. [Likely]
- **Recommendation:** build as if HIPAA applies. It's what patients expect and what Harbor already promises.

## 2. If HIPAA applies (recommended assumption)

Every vendor that stores or processes patient data is a business associate and must sign a BAA:

| Vendor | Role in the app | BAA |
|---|---|---|
| Supabase | Accounts, logs, uploaded files | Team plan (~$599/mo) **plus** a paid HIPAA add-on. Not on Free or Pro. [Likely: third-party sources, Oct 2026] |
| Anthropic (Claude) | Habit coach, meal estimates, any AI reading of lab PDFs | Available on API under a sales agreement, usually with zero data retention. Not self-serve. [Likely]; cost [Guessing] |
| Vercel | Hosts the web app | Only needed if patient data passes through Vercel. The current design calls Supabase directly. [Likely] |
| Email/SMS (Resend, etc.) | Sign-in codes, alerts | BAA needed if messages contain health info |

Also required: a written security risk analysis, access controls, audit logs, encryption, breach-notification procedures, and patients' right to get copies of their records. [Certain]

## 3. If HIPAA does not apply

- **FTC Health Breach Notification Rule.** The 2024 update explicitly covers health apps that combine data from several sources, such as uploaded labs plus user entries. A breach, including sharing data without permission (for example, ad pixels), must be reported to users and the FTC. [Certain the rule exists; Likely it applies]
- **State consumer health data laws.** Weight loss serves 48 states. Washington's My Health My Data Act lets individuals sue and requires separate consent to collect health data. Nevada and Connecticut have similar laws. [Certain they exist] Kansas and Missouri have no comprehensive consumer health privacy law that I know of. [Likely]

## 4. FDA: display is fine, interpretation is not

- Software that only stores, displays or graphs lab values a patient enters is generally **not** a medical device. [Likely]
- Software that interprets results or recommends treatment ("your testosterone is low, increase your dose") can become a regulated device and amounts to practicing medicine. [Likely]
- The app's coach rules already block lab interpretation and dosing questions and send them to Tyler (`supabase/functions/api/guardrails.js`). Keep that.

## 5. The risk most people miss: unreviewed results

If patients upload labs into their provider's app, they'll assume Tyler sees them. A critical value nobody looks at is a liability problem, not just a privacy one. Examples from Harbor's own TRT protocol: hematocrit over 54%, or a PSA rise of more than 1 point. [Likely]
Choose one before launch: (a) a review workflow where Tyler is notified and signs off, or (b) clear, prominent "this app is not monitored; send labs to Tyler directly" terms. (a) is better care.

## 6. App stores

- Apple guideline 5.1.1(ix): apps in highly regulated fields such as healthcare must be submitted by the legal entity that provides the service. **That means Harbor's own Apple Developer organization account, not David's or Holistic Creative Studios'.** [Certain the guideline exists]
- Google Play requires a health apps declaration and a privacy policy that matches.
- Neither store allows health data to be used for advertising. [Certain]

## Options

| | What it is | Cost | Risk |
|---|---|---|---|
| **A. Portal link (recommended now)** | Labs stay in OptiMantra, which already holds them. The app links there and tracks only what patients enter. | $0 extra | Low for labs. App logs still need the HIPAA steps above before launch |
| **B. On-device only** | Patients type a few key markers that stay on their phone and are never sent to Harbor | Low | Low, but Tyler can't see the data |
| **C. Full in-app labs** | Upload PDFs, trend all markers, Tyler review queue | Supabase Team + HIPAA add-on (~$7,000+/yr), Anthropic BAA if AI reads PDFs, attorney time | Highest. Needs everything in sections 2–6 |

## Questions for Harbor's attorney

1. Is Harbor a HIPAA covered entity given self-pay only? Either way, do we follow HIPAA in the app?
2. Is OptiMantra covered by a signed BAA, and can the app link to or pull from it?
3. What review duty does Tyler take on if patients upload labs in the app?
4. How long must uploaded labs be kept if they inform care (Kansas and Missouri record-retention rules)? [Guessing on the specific periods]
5. Washington and other state health-data consent requirements for out-of-state weight loss patients.
6. Final privacy policy, terms and Notice of Privacy Practices for the app (the current pages are placeholders).
