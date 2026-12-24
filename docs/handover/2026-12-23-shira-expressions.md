# SHIRA facial expressions: smile and eyebrows

## Goal
Make SHIRA's face more alive. The owner asked to add expressions and keep everything else as it is (same crystal look, same voice and language settings).

## What changed
- `frontend/src/shira/faceState.ts`: new `face.smileUntil` and `face.browPulse`, plus `express('smile' | 'curious', seconds)`.
- `frontend/src/shira/Avatar.tsx`:
  - Two eyebrows and a smile line, drawn as thin glowing tubes laid on the face surface (`surfaceCurve`), in the look's edge colour.
  - Smile: the line curves up and brightens, the lower lids rise (smiling eyes) and the jaw widens slightly. There is a faint resting smile while idle, listening or speaking.
  - Eyebrows: raise when listening (more as the mic level rises), on sentence emphasis and with a smile. When thinking they furrow (inner ends down and closer) and dip a little when blinking.
- `frontend/src/shira/ShiraExperience.tsx`: smile when the panel opens and when the reply is a greeting (`meta.mode === 'greeting'`). Eyebrows lift ("curious") when a question is sent.

## Decisions and why
- The features are drawn as glowing lines rather than sculpted geometry. They suit the crystal style and need no change to the head mesh.
- Expressions are driven from the existing animation loop and `face` state, outside React. This avoids re-renders.
- No per-letter lip shapes beyond the existing viseme approximation. Browser speech gives no phoneme timing.

## Gotchas/assumptions
- When testing from the console, import the module URL the app actually uses. After HMR, `/src/shira/faceState.ts?t=…` is a different instance from `/src/shira/faceState.ts`. Calling `express()` on the wrong one does nothing. Sending "hi" in the chat is the reliable test.
- oxlint shows the usual react(refs) warnings for ref objects passed as props. This is the same pattern as the existing eye refs and harmless.

## How to verify
1. `cd frontend && npx tsc -b && npm run build`.
2. Open the site and open SHIRA. It smiles briefly.
3. Send "hi". It gives a clear smile with the lower lids raised.
4. Ask any question. The eyebrows lift, then furrow while it thinks.
5. Turn the mic on. The eyebrows rise while it listens.

## Open items/next steps
- The male "digital twin" avatar based on the owner's photo was proposed but not built. The owner chose to keep the current look.
- The 5 colour looks in `looks.ts` remain available in code. There is no picker UI; the default is crystal.

## Links
- [SHIRA accent picker and Hinglish replies](2026-12-23-shira-accent-hinglish.md)
