### 2026-12-02 · Yash · Sign-in, sign-up and invite forms no longer put the password in the address

- Found during a Playwright MCP check at 360 px: pressing Sign in before the page's JavaScript loaded sent the email and password in the page address, because the form had no `method="post"`.
- Kiro added `method="post"` to the three forms with a password field (sign-in, owner sign-up, invite). A plain POST to these pages only shows the page again, and the request log has no form data.
- Checked in the browser with JavaScript off: before the fix, the address held the password; after it, the address is just `/sign-in`. With JavaScript on, sign-in still works. Owner sign-up and invite were not opened in the browser.
