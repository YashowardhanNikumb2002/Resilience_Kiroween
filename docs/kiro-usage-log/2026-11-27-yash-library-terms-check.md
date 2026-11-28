### 2026-11-27 · Yash · Library import: terms must be checked before approval
- Suchith's review of #62 found that an approved source could import with a terms note that still said "not checked" (HC-9). Kiro added the rule to both the file check and a new database CHECK. A planted fault (the CHECK dropped) failed the new test.
- The review form now keeps "Approve" off until the terms answer is "checked". Kiro checked this at 360 px with Playwright MCP.
- A first regex pass labeled one text box with the wrong field. Kiro caught it by counting the labels per field, and fixed it before committing.
