# Notices and wording for the public repository

Drafts for Yash and Suchith to apply when the team confirms the license. Not legal advice. Confirm each person's legal name and that each wants to be named. Nothing here changes the app yet.

## 1. Copyright and license line
Use in `LICENSE` header comments, the README and the app footer:

```
Project Resilience
Copyright (C) 2026 Nishita Amle, Yashowardhan Nikumb and Suchith Pinreddy
Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0)
```

## 2. README license section
```
## License

Project Resilience is free software under the GNU Affero General Public
License, version 3 (AGPL-3.0). You may use, study, copy and change it.
If you run a modified version as a service that other people use over a
network, you must offer those users the source code of your modified
version under the same license. See the LICENSE file.

"Project Resilience" is the name of this project (TM). The license does not
grant any right to use the name or any logo.

This is a hackathon prototype. It uses fictional data only. It is not
medical advice and it is not a medical device.
```

## 3. Source file header
Put at the top of each code file:

```
// Project Resilience
// Copyright (C) 2026 Nishita Amle, Yashowardhan Nikumb and Suchith Pinreddy
// SPDX-License-Identifier: AGPL-3.0-only
```
Team choice: `AGPL-3.0-only` keeps the three of us in control of any new license version. `AGPL-3.0-or-later` would let future versions published by the Free Software Foundation apply automatically. This draft uses "only".

## 4. "Source code" link
Show a "Source code" link in the footer of the demo that points to the public repo. AGPL expects network users to be able to get the source. It also helps judges find the repo.

## 5. "Not medical advice" notice
The demo already must show "Fictional demo data. Not medical advice." (requirement R12.4). The same sentence goes at the top of the README and on the sign-in page.

## 6. Short terms of use (draft for an attorney to review)
Show on first sign-in and link from the footer:

- This is a hackathon demo. Use it only with fictional information. Do not enter real patient data.
- It does not diagnose, treat or give medical advice. It does not replace a doctor, nurse or emergency services.
- In an emergency, contact emergency services.
- Guidance comes from sources the team reviewed. It can be incomplete or wrong. You make every decision about care.
- The demo is provided as is, with no warranty, and the team is not liable for how it is used.
- Do not misuse the demo: no attempts to break in, no automated mass sign-ups, no uploading other people's information.
- Resilience is a project name used by its authors. Do not use the name or logo to suggest endorsement.

## 7. Trademark mark
Write "Project Resilience (TM)" in the README and the app title bar. The TM symbol means we claim the name. It does not register it. Check that the name is free for software first (checklist step 9).

## 8. Library content notice (OD-18)
Add to `content/library/README.md` when the repo is published:
```
The paraphrases in library.json were written by the Project Resilience team and are under the same license as the code (AGPL-3.0-only). Each source links to a publisher. The publisher's own text, name and terms are not covered by this license and stay with the publisher.
```
The rules require the repo to hold everything the demo needs, so the entries the demo uses are public. Any larger reviewed library built later goes in a private repository or database, not in `content/library/`. Do not use a non-commercial license on files the app needs, because that may not count as open source for the hackathon.

## 9. What stays out of the public repo
See the "Keep private" list in `README.md` in this folder.
