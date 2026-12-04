# Protecting Thistled Hearth: checklist

Not legal advice. A lawyer should review the agreement and the terms of use before anything is signed or published.

**Goal (Nishita, 2026-11-22):** for now this is a hackathon project. Reduce the chance that anyone copies, steals or misuses it.

**Honest limits.** The hackathon requires a public repo with an open-source license and the `.kiro` folder, so the idea in our specs becomes public. A license sets conditions and gives us the right to enforce them. It cannot stop copying, and open-source licenses cannot ban commercial use.

## Checklist
| # | Step | Owner | Status |
|---|---|---|---|
| 1 | Choose the license (OD-18). Decided 2026-11-29: code under `AGPL-3.0-only`. Library entries the demo uses are public under the same license. A larger reviewed library, if built, stays out of the public repo. The hackathon rules require the repo to hold all source and assets the demo needs, so the demo entries cannot be withheld | Team | Decided. **Decided by Yash and Nishita; Suchith confirms with the ownership agreement (step 5), which must be signed first** |
| 2 | Official license text at the repo root as `LICENSE` | Yash | Done 2026-12-03 (#1): `LICENSE` is the official AGPL-3.0 text from gnu.org, the same bytes as `LICENSE-AGPL-3.0.draft.txt` |
| 3 | Copyright notice, README license section, file headers, "Source code" link | Yash, Suchith | Draft: `notices.md` |
| 4 | "Not medical advice" banner and short terms of use | Suchith (banner), attorney (terms) | Draft: `notices.md`. The banner is already required by R12.4 |
| 5 | Team agreement | Team, then a lawyer | Outline written, kept privately. Not signed |
| 6 | Each member confirms their contributions are theirs to license | Each member | **Not done. Do this before the repo goes public** |
| 7 | Publish from a clean new repository, so the full case study and family story are not in the public history (OI-21) | Yash | Waiting for the team to agree |
| 8 | Publish late, close to the Dec 4, 2:00 pm PT deadline, once everything else is ready | Yash | Later |
| 9 | Check that "Thistled Hearth" is free to use for software. Use ™ for now | Nishita | Done 2026-12-04: Yash confirmed the name is free to use. No trademark records were searched by Kiro. |
| 10 | Scan dependency licenses in the build so an incompatible library cannot slip in | Yash | Later |
| 11 | Read the AWS and Kiro terms about who owns code Kiro generates | Team | Not done. Nobody has confirmed an answer |
| 12 | Optional: register the copyright (US Copyright Office) | Nishita, after the repo is public | Later. I have not verified the fee |

## Keep private (not in the public repo)
- The full case study and your family story (OD-19). Publish a summary instead.
- Strategy and judging notes, and other private notes.
- Real names of anyone who is not on the team, and any real patient data (there is none).

## Nishita's answers to Yash's answer sheet (draft, not sent)
```
License choice:            [x] AGPL-3.0-only  (decided 2026-11-29 by Yash and Nishita; Suchith confirms)
Goal (question 1):         [x] a  block closed copies and misuse
Hosted changed copy OK (3):[ ] not answered
Owner of copyright (4):    [ ] not answered
Publish from a clean new repository:   [x] yes
Who drafts the team agreement:         [ ] not answered (outline written; a lawyer should draft the real one)
Name check / trademark owner:          Nishita (step 9)
Who reads the AWS/Kiro terms:          [ ] not answered
```
