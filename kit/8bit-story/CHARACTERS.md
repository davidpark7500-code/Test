# Cast

The reference sheets are in `refs/characters/`. Attach the right sheet as an image reference whenever a character appears. Describe the character with the exact wording below, using the age and outfit for that shot. Keep the grey sheet backgrounds; they are what the style was approved on.

| Sheet | Character | Exact description to reuse |
|---|---|---|
| `protagonist.png` | **The protagonist (YOU)**, shown at 8, 35 and 80 | messy dark-brown hair. Age 8: red t-shirt, blue shorts. Age 35: blue (navy) hoodie and jeans, OR navy suit with red tie, OR black funeral suit. Age 80: grey-white hair, thin glasses, grey mustache, purple cardigan, wooden cane. Same face at every age. |
| `dad.png` | **Dad** | a kind father in his late 40s, thick brown mustache, grey streak in his hair, green plaid flannel shirt, jeans, work boots; warm laugh, quietly proud |
| `maya.png` | **Maya** (daughter), shown at 3, 4, 7 and 30 | long dark-brown hair with bangs, big brown eyes. Age 3: pink tutu and pink bow. Age 4: yellow raincoat, yellow boots, yellow umbrella. Age 7: light pink dress. Age 30: teal blouse, dark trousers. Same face and bangs at every age. |
| `june.png` | **June** (granddaughter, age 6) | auburn pigtails with bangs, freckles, big brown eyes, sunny yellow t-shirt, blue overall shorts, white sneakers |

## Making a new character in the same style

Use two image references: (1) `refs/style-anchor.png`, (2) any loose concept image of the new person. Prompt:

> Character reference sheet. Use the CHARACTER DESIGN ([face, hair, outfit]) from the second reference image, redrawn in EXACTLY the chunky low-resolution pixel-art style of the first reference image: big obvious square pixels as if drawn at low resolution and scaled up with nearest-neighbor, limited 32-color palette, flat clean pixels, no dithering pattern, no anti-aliasing. Plain flat warm light-grey background. [Name, age]: front view, 3/4 view, side view, [two or three expressions or poses the story needs]. No text.

Then save the result into `refs/characters/` and add a row to the table above.

## Signature props

- **The quarter.** A shiny gold 1994 Washington quarter that catches the light. It is the film's symbol and the "coin" you insert to CONTINUE.
- **The lemonade stand.** Yellow-and-white striped awning, hand-painted "LEMONADE 25¢" sign, glass pitcher, paper cups, crate of lemons, white picket fence, a big oak.
- **The rocket logo.** On his laptop, boxes and mugs: the startup's brand.

## Higgsfield elements (saved in My Elements)

These are the same sheets saved as Higgsfield "elements".
- **In tool calls,** put `<<<element-id>>>` inside the prompt of a supported image model, such as `gpt_image_2_6`. In the Higgsfield app, type `@name`.
- **Video:** elements don't work with `magi_2`. For our pipeline, use them on the image (plate) step, then animate the plate.

| Element | @name | id |
|---|---|---|
| Protagonist | `char_8-bit-story-protagonist` | `322eab73-5b8d-43ec-a5ba-0615c3aec107` |
| Dad | `char_8-bit-story-dad` | `0c29f8ad-0967-46eb-8cba-354bdde1da71` |
| Maya | `char_8-bit-story-maya` | `920ce55f-d381-4ea9-85f9-1a3fb6b3e589` |
| June | `char_8-bit-story-june` | `c2f292f4-1332-47be-b80f-1f7e6b262eb1` |
| Style anchor | `other_8-bit-story-style-anchor` | `22e66f2a-69c8-410b-a0b3-d0ec2ae92b13` |
