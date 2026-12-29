# Family Vitals

One place for a family's lab results, medicines and readings. [Open the demo](https://ayushr560.github.io/Ayushr560/projects/family-vitals/)

- Tests from different labs are matched to one common name, so they sit on one trend line.
- Stock and dose schedules give the days left for each medicine.
- The private version keeps data in Postgres, in 40 tables, each with row-level access rules.
- The AI assistant proposes an entry and the person confirms it before it is saved.

**Left out on purpose:** AI diagnosis and dose changes. This app is a record, not medical advice.

All people and results in this repository are made up.

## Run it

Serve the folder with any static server, for example `python3 -m http.server`, and open the page. `sample-data.js` holds made-up data. `demo-shim.js` stands in for the private back end, so nothing is sent anywhere, and AI features are off.

## How it was built

I set the problem and the requirements, used each version and decided what to change. Claude, an AI model, wrote most of the code.

