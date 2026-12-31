# Security policy

Unreleased local alpha. Only the development head receives fixes. **Do not publish this compute endpoint or forward its port.** There is no user authentication, remote abuse prevention, durable queue or process sandbox. Use a trusted workstation, browser profile and loopback interface. Browser storage and downloads are unencrypted. No analytics or external application requests are required after installation.

For suspected vulnerabilities avoid public issues, personal data and real engineering files. Proposed private channel after repository setup: GitHub private vulnerability reporting under Security → Report a vulnerability, if enabled. No private endpoint has been confirmed. If unavailable, request a private contact from the maintainer without disclosing exploit details. Include affected revisions, minimal synthetic inputs, impact and suggested mitigation privately. The maintainer should acknowledge, triage, reproduce safely, test a fix and coordinate disclosure.

See [threat model](docs/threat-model.md). Before release, run the verification suite, scan for secrets, review lockfile changes and package notices, resolve advisory findings, enable a private contact and get an independent review. The OSV endpoint was inaccessible during local checks. Repeat that query from an authorized network. No security audit or certification is claimed.
