# Student Opportunities Network

SON helps Santa Sophia Catholic College students in Years 7–12 find extracurricular activities, school programs and learning opportunities.

[Publication and testing report](PUBLICATION_QA.md) · [Verification notes](VERIFICATION.md) · [Review register](qa/catalogue-review.csv)

## Maintain the school directory

The site is two standalone pages. There is no build, remote data feed, account system or analytics. Keep the JSON arrays inside the existing script blocks so the fortnightly update and both smoke tests can still read them.

1. Review the current call on the organiser’s own page. Check dates, region, age, cost, accessibility, approval, available places and current forms. Keep additional evidence in the review notes. Never put student records, private forms, authentication tokens or personal contacts into this public repository.
2. Update `DATA` in `index.html` and `QUALIFICATIONS` in `qualifications.html`. Keep every stable ID, including for recurring rounds. Update the existing entry when the next intake is confirmed. A new record needs a unique ID, a meaningful summary and a safe public HTTPS source. Use the existing `level`, `category` and `kind` values where possible. The type dropdown must contain every kind.
3. An open call needs `status: "open"`, a current `checked` date, an evidence note in `origin` and a source URL. For fixed deadlines set `deadlineISO` to YYYY-MM-DD and use `deadline` to record a date or confirmed time and time zone. Omit the ongoing flag. For confirmed rolling participation set `ongoingConfirmed: true`, `deadlineISO: ""` and `deadline: "Ongoing — no published closing date"`. Recheck these routes every fortnight, including vacancy and task supply. Set `eventEndISO` only for a known participation end. Never substitute an event date for a closing date.
4. Use `upcoming` for announced future rounds, `watch` for uncertain availability and `archive` for past rounds. A passing date can retire a record but cannot prove that a new intake has started. Leave historically useful records available to saved shortlists. Use `review` for a specific caveat. If an old URL has become unsuitable, clear it and add a review note. Check pick IDs and any changes to hubs.
5. For courses, record the provider, delivery, access restrictions, assessment, recognition, fees and dates separately. Use `staffOnly` for regulated or unresolved pathways. A free lesson does not guarantee a free certification. Use `price: "unknown"` where pricing is unclear.
6. Run both tests, inspect the screenshots and update the evidence register or create a dated replacement. The CSV is a review snapshot, not a runtime input. Use a branch and pull request. Preserve the school bookmark and tour storage keys, backup formats, noindex and privacy settings.

## Local checks

Use Node 22 or later. Playwright and Chromium are development tools only. The browser check starts a temporary loopback server, uses isolated browser contexts and saves screenshots in `qa-artifacts/`.

```sh
node qa/check-site.mjs
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node qa/browser-smoke.mjs
```

The branch does not change hosting. An authenticated school deployment requires a separate decision by the College.
