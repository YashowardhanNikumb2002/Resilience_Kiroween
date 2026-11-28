# Mascot brief: the Resilience pumpkin

> **Final art chosen (2026-11-26).** Nishita made the final pumpkin with Google Imagen 3 (in Gemini) from this brief and her own specification. It is original art, not copied. Her prompt: "Cute kawaii pumpkin mascot, flat vector illustration, wider than tall, six rounded lobes with soft darker grooves, short thick green stem, one small curly tendril and a small autumn leaf, warm orange gradient with a light source at the upper left. Simple round black eyes with a white highlight, a small closed smile, soft rosy cheeks, calm friendly face. A soft warm glow behind it. Centered, transparent background, no text, no carved face, no candle, not spooky." Gemini delivered a 1408 x 768 JPEG sheet, not an SVG, and its checkerboard background is drawn into the picture, not transparent. Files: `assets/mascot/pumpkin-source-sheet.jpeg` (Gemini's sheet, as delivered), `assets/mascot/pumpkin.png` (the day pumpkin cut out by Kiro on a transparent background, 512 px), and `assets/mascot/pumpkin-size-check.png` (24 to 160 px on the three backgrounds). The night view uses the same file, dimmed in CSS (brightness 62 percent, saturation 75 percent, softer glow), so there is one drawing to maintain. The glow is added in CSS. Gemini's sheet showed a white pumpkin on the beige box at some sizes; we do not use that version. The rest of this brief is kept as the record of what was asked for.

Use this brief in any tool or model. Attach Nishita's reference picture (the cute pumpkin with simple black round eyes, a small smile and rosy cheeks) with it.

## What it is for

A small, warm presence that sits next to words the app says to the caregiver. It tells them "you are not alone" without a word. The rest of the app is plain blocks and letters, so this is the only warm thing on screen.

Where it appears: beside the thought for today, trends and progress notes, info points, onboarding text, tips and empty states.

Where it never appears: the urgent notice, the "Is anyone in danger?" step, crisis numbers, and any screen shown to the person receiving care.

## Look

- A cute, friendly pumpkin, clearly a pumpkin and not an orange. Wider than tall, with 5 to 7 rounded lobes separated by soft darker grooves, a short thick green stem, and one small curly tendril. One small autumn leaf is optional.
- Face: two simple round black eyes, each with one white highlight dot. A small closed smile. Soft rosy cheeks. No eyebrows, no teeth, no tears, no open mouth.
- The same calm face every time. It never looks happy about a good week or sad about a hard one.
- A soft warm glow behind and around it, like a gentle light, not a hard outline.
- Soft, rounded shapes. Gentle shading, one light source from the upper left. Flat vector style with light gradients, not 3D, not realistic, not glossy plastic.
- Not a jack-o-lantern. No carved face, no candle, no spooky look.

## Colors (match the app's soft lavender palette)

| Part | Day | Night view (dimmer) |
|---|---|---|
| Body light | #F59A3B, highlight #FFC070 | #BD7330, highlight #D9A064 |
| Body dark | #E8731F | #A55A24 |
| Groove / edge | #B8500F | #7A3F14 |
| Stem | #5B7A34, shade #3F5A22 | #44592A, shade #2F4019 |
| Tendril and leaf | #6E9A45 | #506E34 |
| Glow | #FFC66B | #E6BE8A at lower strength |
| Eyes | #2B1B14, highlight #FFFFFF | #1E140F, highlight #F3EEF8 |
| Cheeks | #F0604C | #B85A45 |

It sits on a pale lavender card (#F4F2F8) by day and a dark card (#1F1D28) at night, and on a warm beige note box (#F8EBDD). It must look right on all three.

## Technical needs

- Final file: SVG, one self-contained file, viewBox 0 0 120 120, no text, no external fonts or images. Transparent background. Keep the glow inside the box so it is not clipped.
- Also supply the night version as a second SVG, or a note on which colors change.
- Must read clearly at 24, 40, 56 and 96 px. Check the small sizes. The eyes, cheeks and lobes must still show at 24 px.
- Decorative only: no alt text and no animation. It does not move, blink or make sound.
- Keep the file small (under about 6 KB if you can).
- Original artwork only. Do not copy an existing character, brand mascot or stock image. If an AI tool made it, tell us which tool and keep the prompt, because the hackathon needs to know how it was made.

## Rejected so far (do not repeat)

- Flame, lantern, jack-o-lantern, owl, ghost, raven, moth.
- Smooth round pumpkin with faint ribs: it looked like an orange.
- Anything with moving parts or expressions that change.

## Starting prompt for an image model

> A cute kawaii pumpkin mascot, flat vector illustration, wider than tall, five rounded lobes with soft darker grooves, short thick green stem, one small curly tendril and a small leaf, warm orange gradient with a light source at the upper left. Simple round black eyes with a white highlight, a small closed smile, soft rosy cheeks, calm friendly face. A soft warm glow behind it. Centered, transparent background, no text, no carved face, no candle, not spooky.

## What to hand back

1. Day SVG, night SVG (or color notes).
2. A 1024 px PNG preview on transparent background.
3. A screenshot at 24, 40, 56 and 96 px on the three backgrounds above.
4. The tool or model used and the prompt.

## Check before accepting

- [ ] Looks like a pumpkin at first glance, not an orange or a tomato
- [ ] Face is calm and the same in every use; no tears, no teeth
- [ ] Readable at 24 px
- [ ] Looks good on lavender, dark and beige
- [ ] Glow is soft and not clipped
- [ ] Nothing spooky; fits a caregiving app
- [ ] Original; tool and prompt recorded
