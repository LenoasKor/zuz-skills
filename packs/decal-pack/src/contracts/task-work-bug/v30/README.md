# Portable registration authority policy v30

The stable registration entry checks this contract before starting a portable write. It reads
`config/its-authority.json` in both the requested worktree and the canonical record worktree.
A missing policy retains standalone behavior. Unreadable, malformed, unsupported, and non-file
policies stop registration without modifying the policy or issuing a number.

A paired device delegates using its saved route. A pending pairing requires local confirmation.
When either checkout requires shared issuance, this device may use the local broker only if the
device's saved authority projects include a matching checkout and its label matches every required
policy that specifies an authority. Discovery remains a separate compatibility check for projects
without a policy that can be reached by unpaired devices; failure to discover does not override the policy.

Previews remain read-only. This contract decides a route and does not issue IDs or write settings.
