# Job-matching agent

Reads company career pages every morning and keeps only the few openings worth a person's time. [Open the demo](https://ayushr560.github.io/Ayushr560/projects/job-matching-agent/app/)

## One real run, 29 December 2026

| Step | Openings left |
| --- | --- |
| Read from 1,554 career pages | 184,963 |
| Title fits | 12,513 |
| Place fits | 2,090 |
| Posted in the last 45 days | 983 |
| Years of experience fit | 40 |
| Kept after a full read | 1 |

59 career pages gave no answer that day, 58 of them on Workday.

## Design

- **Cheap checks first.** `scanner/scan.py` uses only the Python standard library and public job feeds. It narrows by title, place, date and years, so the AI model reads a few dozen adverts and not thousands.
- **Scores with reasons.** The model scores title, basics, description, career value and pay, and writes why the job fits and what is missing.
- **No automatic applying.** The person presses submit.
- **Privacy check.** `scanner/check.py` stops one user's name, mail or phone number from entering another user's documents.

## Known limits

- LinkedIn and Naukri are not read, because they do not allow automated reading.
- Pay is often missing from adverts, so many figures are estimates and are marked as such.

## Try the scanner

```
cd scanner
echo '[]' > seen.json
python3 scan.py profile.example.json seen.json out.json --keep 20
```

The app is in `app/`.

## Run it

Serve the folder with any static server, for example `python3 -m http.server`, and open the page. `sample-data.js` holds made-up data. `demo-shim.js` stands in for the private back end, so nothing is sent anywhere, and AI features are off.

## How it was built

I set the problem and the requirements, used each version and decided what to change. Claude, an AI model, wrote most of the code.

