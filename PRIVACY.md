# Privacy and data handling

_Last updated 22 December 2026. The same text is shown in the app at `/privacy`._

## In short
- There are no accounts, no sign-in, no analytics and no advertising trackers.
- CV files uploaded for mechanism analysis are **not stored**.
- The only things kept on the server are sessions a visitor chooses to save in Workspace, and a simple activity count.
- Saved sessions are visible to **every** visitor, so do not save confidential work.

## Uploaded CV files
When you use Mechanism Analysis or Batch Processing, the file is read in the browser and the potential–current values are sent to an ElectroSim server function (`POST /api/extract`). The function computes the result and returns it. ElectroSim does not write the data to its database or to its logs; it is discarded when the request finishes. Server functions run on Vercel in the United States.

## What is stored on the server
| Data | When | Who can see it | Kept until |
|---|---|---|---|
| Workspace sessions: name, Simulation Studio parameters and results | Only when a visitor clicks "Save" | Every visitor | Someone deletes it |
| Activity log: short event label (e.g. "Simulation · reversible · 100 mV/s") and timestamp | Each simulation or report export | Dashboard counters | Not yet pruned |
| Assignments, submissions, grades | Switched off (`NEXT_PUBLIC_ENABLE_ASSIGNMENTS` unset) until instructor sign-in exists | n/a | n/a |

The database is hosted by Supabase (PostgreSQL) in Mumbai, India.

## What is stored in the browser
Role, display theme and quiz progress are kept in the browser's local storage. They never leave the device.

## Hosting providers
Vercel and Supabase may keep standard technical logs (IP address, time, requested address) under their own privacy policies. ElectroSim does not use these logs to identify visitors.

## Questions or deletion requests
Open an issue at https://github.com/shreshthsinghal/ElectroSim/issues.
