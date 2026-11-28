# Knowledge library
`library.json` holds the knowledge-library entries (tasks 4.2 and 7.4): sources, scenario cards with up to three options each, and red-flag rules (filled in 4.3). Each source holds a link and a paraphrase in our own words, never copied publisher text (HC-9). Nishita approves each entry before the app may use it (OD-9), and she approves by seeing the result.

- **Only `approved` entries are shown.** Draft entries are stored but nobody can read them, and guidance shows the "no approved match" safety information.
- **Check the file:** `npm run library:check`. `npm test` runs the same check, so a pull request with a broken file fails CI.
- **Load it:** `npm run library:import` (Yash only; needs `.env.local`, refuses hosts not on `DEMO_RESET_ALLOWED_HOSTS`). It is repeatable: running it twice changes nothing. An entry removed from the file is retired, never deleted, and each run writes one `library_imported` audit entry.
- Keys starting with `_` (such as `_note` and `_drafted`) are notes for people and are not imported.
- **Before an entry is approved:** its `_drafted` list must be empty (Nishita kept or changed each drafted field), and for a source the publisher's terms must be checked: a `terms_check_note` that still says "not checked" is refused by the check and by the database (HC-9).
- **What people still check:** the file check does not know who the reviewer is, so the pull request review is the control that Nishita approved an entry. It also cannot tell a paraphrase from copied text. It caps a summary at 800 characters, and the rest relies on the review.
