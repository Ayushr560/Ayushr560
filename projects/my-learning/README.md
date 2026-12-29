# My Learning

One short lesson a day, then recall it, explain it and meet it again later. [Open the demo](https://ayushr560.github.io/Ayushr560/projects/my-learning/)

- Each lesson ends with a quick check and a "teach it back" box.
- Finishing a lesson writes a linked note and adds flashcards on the FSRS schedule.
- Reads PDF, Word, PowerPoint and Excel files in the browser.
- The demo holds ten lessons on the steel industry, with sources.

**Why this loop:** a [review of 242 studies](https://www.frontiersin.org/articles/10.3389/feduc.2021.581216/full) found spacing and practice testing help more than re-reading or highlighting.

`pdf.js` and `pdf.worker.js` are Mozilla's PDF.js, under the Apache 2.0 licence.

## Run it

Serve the folder with any static server, for example `python3 -m http.server`, and open the page. `sample-data.js` holds made-up data. `demo-shim.js` stands in for the private back end, so nothing is sent anywhere, and AI features are off.

## How it was built

I set the problem and the requirements, used each version and decided what to change. Claude, an AI model, wrote most of the code.

