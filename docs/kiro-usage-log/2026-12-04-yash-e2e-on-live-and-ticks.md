### 2026-12-04 · yash · End-to-end tests on the live site, then ticking 3.10 and 3.12
- After publishing to `release`, Kiro ran the Playwright journeys J1, J2, J3 and J7 against the live Netlify site using the hosted env file. All passed. J1 step 10 had a `fixme` because `/progress` did not exist; Kiro removed it, and it passed too.
- Kiro added two live checks to J3: the shift shows who is next, and the next caregiver's handoff shows the prepare task line. The first draft asserted the prepare line on the unsigned form and failed on the live site, where it only shows on the signed handoff. Kiro moved the check there.
- Kiro ticked 3.10 and 3.12 on the strength of passing tests and the live run. It did not tick 5.2 and 5.3, which are marked in progress and have open items for Nishita.
