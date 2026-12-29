# Cohort tracker

A fair way to choose who attends company talks on campus. I built it alone, in Excel, for my cohort at IIM Kozhikode in 2025. **[Try the web version](https://ayushr560.github.io/Ayushr560/projects/cohort-tracker/)**, which uses made-up students.

**The problem.** Each cohort had to send people to every company talk. Many said they had class, nobody could check, and the cohort kept getting fined.

**The answer.** Enter the date and time. The tracker looks up every class running then, marks who is free, and puts the person with the fewest points first.

| What you did | Points |
| --- | --- |
| Attended online | 1 |
| Attended on campus | 4 |
| Attended on campus and missed a class | 8 |

**What the log shows.** 18 students, 20 events from July to September 2025, and 66 of 70 seats filled.

**What changed.** The fines stopped. The scores were open to the whole cohort, so excuses stopped working. People began to plan ahead and volunteer for earlier talks.

## How the Excel version works

1. `XLOOKUP` on date and time returns every class in that slot.
2. `MATCH` compares those classes with each student's subjects. A zero means the student is free.
3. `COUNTIFS` over the event log counts online and on-campus visits, and the score is `on campus * 4 + online * 1 + classes missed * 4`.

The workbook is private because it holds classmates' names and timetables. The web version (`tracker.js`) was built with Claude in December 2026 and follows the same scoring. Excel left the final pick to a person, and the web version suggests the names.
