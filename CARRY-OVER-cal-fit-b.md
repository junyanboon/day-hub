# cal-fit-b carry-over (Shipper, 2026-11-30)
Built, unit suite green (1220), new e2e calendar-click-fit green (8 checks). Fixed e2e files calendar-commute (157 pass solo) and calendar-commute-suggest (pass).
Open: calendar-commute-ended (passes on computer up to the "reload whose first check fails" step, then times out waiting for #cmBox .cmleave .big at line 162; compare with origin/main under no load: logs /private/tmp/ended-base.log vs ended-mine.log), calendar-sheet (Type chips, phone), calendar-commute-places and calendar-location-places (phone 300 ms pause), all probably load flakes (another session ran a full e2e at the same time), not yet compared to main.
Not yet done: full unit rerun, fresh code-review, PR, "Reviewed sha" line.
Commute rule: walk at 20 min or less on foot (straight line x1.3, 4.8 km/h), else faster of drive and transit by estimate (drive 3 min + 30 km/h, transit 8 min + 20 km/h); no coordinates means walk.
