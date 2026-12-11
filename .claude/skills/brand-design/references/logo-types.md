# Logo types and brand architecture

Source: Denny Kurien's short "7 Ways Top Brands Design Their Logos". It covers the 7 logo types and 4 brand-architecture models. The example brands come from the video and its description. The "when not to", construction and app-icon notes were written for this skill.

## The 7 logo types

| Type | What it is | Use when | Avoid when | Examples |
|---|---|---|---|---|
| **Pictorial mark** | One recognisable image stands for the brand | The image is ownable and tied to what the business does or its name | The image is generic for the industry (a lightbulb for an electrician, a flower for a florist) | Apple, Twitter's bird |
| **Lettermark / monogram** | Initials become the identity | The name is long or hard to say and needs instant recall | The initials are meaningless to strangers and there's no budget to teach them | H&M, IBM |
| **Wordmark / logotype** | Typography only; "your font becomes your brand" | The name is short, distinctive and memorable | The name is long, generic or descriptive | FedEx |
| **Combination mark** | Text and symbol together; the most common type | Most new businesses. It's flexible: use both now and maybe drop the text later | You can't afford to make both parts strong; one weak half drags the other down | Most brands |
| **Emblem** | Text enclosed in a badge, crest or seal | The brand needs to signal heritage, trust or authority (public agencies, universities, breweries, trades) | It has to work at 16px or in an app icon; emblems lose detail small, so make a simplified mark too | Starbucks, Harley-Davidson |
| **Abstract mark** | A symbol with no literal meaning; meaning is built over time | There's long-term budget for exposure, or a meaningful abstract form can be made that hints at the idea | A small business needs to be understood today. An abstract mark with no exposure means nothing | BP, Pepsi |
| **Mascot** | A character represents the brand | Personality and emotional connection matter (food, kids, games, community apps) | The brand needs to feel premium or serious, or nobody can maintain the character across uses | KFC's Colonel, Duolingo's owl |

### Rules
- **Explore at least 4 of the 7 types** in the 9 concepts (Stage 5) before converging. Don't default to a combination mark just because it's common.
- Pick the type from the **name** and the **job**: is the name short and strong? → wordmark. Is it long? → lettermark. Does it need trust or heritage? → emblem. Does it need warmth? → mascot.
- **Every logo needs a responsive set:** full lockup → compact lockup → mark-only → favicon or app icon. An emblem or wordmark still needs a mark-only form for avatars and icons, often a lettermark from the same system.
- **Generic pictorial marks fail.** Push for a specific angle on the business, its name or a story, not the industry's stock symbol.
- **Construction:** build marks on a grid, use the brand fonts for any type (or custom-draw the letters), use optical rather than mathematical balance, and limit the mark to two colours plus a one-colour version.

### App icons
- Mark-only, no text. Even letters are better as a single bold lettermark.
- Design on a 1024px canvas with the platform corner masks in mind. Check at 29px and 60px.
- Wordmarks and emblems need a dedicated icon version. Don't shrink the full lockup.

## Brand architecture: how logos live together

"Logos don't live alone. They live inside a system." Decide the architecture **before** designing the logo whenever someone has, or plans to have, more than one product, app or service.

| Model | Structure | Example | Use when | Logo implication |
|---|---|---|---|---|
| **Branded house** | One brand, many services | FedEx (Express, Ground, Freight) | All the products serve the same audience and share a promise | One master logo; services are text or colour variations |
| **Sub-brands** | One master brand, many named products | Apple (iPhone, Mac, Watch) | Products need their own names but benefit from the parent's trust | Master mark + a shared naming and type system for products |
| **Endorsed brands** | Independent brands, each backed by the parent | Marriott (Courtyard by Marriott) | Products serve different markets but the parent's credibility helps | Each has its own logo plus an "by [Parent]" endorsement lockup |
| **House of brands** | Many independent brands; the parent stays invisible | Procter & Gamble (Tide, Pampers) | Products serve conflicting audiences or might be sold separately | Fully separate identities; the parent is a corporate logo only |

### Deciding
1. Do the products share an audience? → Branded house or sub-brands.
2. Would one product's failure or tone hurt the others? → Endorsed or house of brands.
3. Might any be sold or spun off? → House of brands.
4. A solo founder with limited time? → Prefer a **branded house or sub-brands**. Every independent brand multiplies the design, content and upkeep work.

For sub-brand systems ("one system, multiple expressions, all aligned"), define in `brand.md`: the shared elements (type, grid, logo construction, voice), the variable elements (an accent colour per product, an icon per product), and the naming pattern.
