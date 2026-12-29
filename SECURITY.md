# DropCode security policy

## Report a vulnerability

Open the **Security** tab of the repository where you found the issue. If **Report a vulnerability** is available, use it to send a private report.

If the button is unavailable, open an issue in that repository titled **Request for a private security contact**. Ask the maintainer for a private channel and wait for a reply before sharing details. Keep vulnerability details, screenshots, and reproduction steps out of public issues and pull requests.

For an incident on a hosted instance, contact its operator directly. The repository maintainers may have no access to that deployment.

## What to include privately

- The affected commit or release, Node.js version, and relevant browser or proxy configuration.
- The affected route or feature, expected behavior, observed behavior, and potential impact.
- Minimal steps to reproduce using synthetic data on an instance you control or have permission to test.
- Any workaround or suggested fix you have verified.

Redact share codes, passwords, creator tokens, download URLs, and personal information. Avoid attaching live storage files, uploads, or unredacted logs. Coordinate public disclosure with the maintainer so operators can prepare for a fix.

## Version scope

Use the latest commit on `main` as the reference for reports. If you found the issue on an older version, include its commit ID. No maintenance schedule or backport commitment has been published for older releases.

## Protecting a deployment

- **Transport and logs.** Terminate HTTPS at a trusted reverse proxy. Restrict direct access to the HTTP server. Redact codes in request paths, download tokens in query strings, and the `x-creator-token` header from logs.
- **Storage.** Serve only `public/` as static content. Restrict access to `data.json`, temporary files, backups, and `uploads/`. DropCode stores share text and uploaded files without application-level encryption. Expiry does not erase backup copies.
- **Browser access.** Anyone with a valid code can open an unprotected share. The browser stores creator tokens and recent codes in local storage. Use a trusted browser profile and avoid sharing it with others.
- **Abuse prevention.** Rate limits run in memory and reset on restart. Check how the proxy forwards client addresses before relying on per-IP limits. Monitor disk space and treat uploaded files as untrusted.
