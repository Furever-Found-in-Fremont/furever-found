# Upgrade to PawPlacer SDK 3, and keep the last good list of Animals

PawPlacer SDK 3.x checks every pet in a list response, and if even one doesn't match what it expects, the whole list call fails. That includes a species, size or Age category the SDK version we pin doesn't know yet. On its own, that would bring back the blank Adopt page we fixed by skipping bad records one at a time. We still chose to upgrade, because 3.x hides non-public and sample records on PawPlacer's side and pages through every Animal. To make up for the stricter checking, the Worker keeps the last list that loaded fine. When a fetch fails, it shows that list for up to 7 days and logs a warning. After that, it shows the friendly "try again later" page.

## Considered options

- **Accept the failure.** One bad record would blank the Adopt page until someone fixed the record or upgraded the SDK.
- **Call PawPlacer's web API directly, without the SDK.** We'd keep checking records one at a time ourselves, but we'd have to keep up with every API change by hand.
- **Stay on SDK 1.x.** No shutdown date has been announced, but we'd keep the 100-pet cap and lose PawPlacer's own public filter.

## Consequences

- For up to 7 days, the site can show an Animal that has since been adopted. We accept that over a blank page.
- The warning only appears in Cloudflare's logs, and nobody is alerted. Revisit if the fallback is ever actually used.
- Because the SDK version is pinned exactly, when PawPlacer adds a new value we have to upgrade the SDK. Until then, the site runs on the last good list.
