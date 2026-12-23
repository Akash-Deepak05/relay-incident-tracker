# How Relay handles an incident

## Follow one request

When an engineer selects **Post update**, the dialog collects the status, note and the version of the incident they opened. The shared Zod schema checks the input. The fetch helper sends a PATCH request and converts the JSON error response to a message the dialog can display.

Express validates the request again. A caller can bypass the React form, so the server accepts only known fields and rejects a change with no effect. The server generates the timestamp and timeline summary. MongoDB stores the fields and event in one document. The API returns the updated document, and React moves it to the top of the list. Counts and the activity view are derived from that list.

## Why check the version twice?

Imagine two tabs both open incident 15 at version 2. The first tab marks it resolved. MongoDB matches the ID and version, writes the change and increments the version to 3. The second tab still has version 2.

The initial check catches a request that was already stale when the server read the document. The write filter handles a second case where both requests read version 2 before either writes. Only one update can match. The losing request gets HTTP 409 and cannot append a misleading event.

Try this in two tabs. Open the same incident in both, save different notes in each, then refresh after the conflict. Only the accepted note should be visible. Deletion checks the same version so an old tab cannot delete a newer update.

## Why embed history?

The main operation changes the status and appends an event. A single MongoDB document lets one update use `$set`, `$push` and `$inc` atomically. This keeps the timeline consistent without a multi-document transaction. The cost is document growth. A high-volume service could store events separately, paginate history and use transactions where needed.

The `counters` collection uses an atomic increment to allocate human-readable numbers. That allocation is separate from insertion. Gaps are acceptable because the number identifies a report and never represents the total count.

## Bugs caught during development

**An omitted description could overwrite stored text.** A partial schema inherited the create-time default of an empty string. Parsing a note-only update supplied a description that the caller never sent. The update schema now removes that default. The test submits a note and reads the document directly to verify the original description.

**An immediate local restart could lose recent writes.** On Windows, stopping the development MongoDB process immediately after seeding left only 8 of 15 reports on restart. The persistent development connection now requests journal acknowledgement. The regression test seeds a new directory, creates a sixteenth report through the API, closes the database, opens the same directory and compares the entire sorted response. It also checks that a second seed attempt leaves the database alone.

## What to change for a hosted team

Add identity and per-workspace access checks before exposing the API. Track the actor on each update. Use server-side search and paginated results, then compute overview counts independently of the visible page. For real-time collaboration, subscribe to versioned changes and retain the conditional write filter.
