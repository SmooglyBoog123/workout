# Workout

Phone-only workout tracker. Calendar of training days, Push / Pull / Legs workouts generated for dumbbells (Bowflex SelectTech 552), a bench and bodyweight, and stats. Data stays on the phone (localStorage); Settings has Export / Import for backups.

Add it to the home screen (Share > Add to Home Screen) so iOS keeps the data and it runs offline.

## How the workouts adapt

- Log each set with how many reps you had left (0, 1, 2, 3+). Holds log seconds left.
- Estimated max per set = weight x (1 + (reps + reps left) / 30): the Epley formula with reps in reserve, from the RIR-based RPE scale (Zourdos et al. 2016; Helms et al. 2016).
- Next target = heaviest dumbbell where you should reach the rep range with about 1 rep left. Ranges: main lifts 6-10, second lifts 8-12, small lifts 10-15 (some 12-20). Muscle growth is similar across light and heavy loads when sets are hard (Schoenfeld et al. 2017).
- Hit the target with reps left: +1 or +2 reps next time. Past the top of the range the reps keep climbing until the next dumbbell is reachable, because dumbbell jumps are big.
- Miss once: same target again. Miss twice in a row: the target is rebuilt from those two sets (lighter or fewer reps).
- RIR-based adjustment gave equal or slightly better strength than fixed percentages in trained lifters (Helms et al. 2018; Graham & Cleather 2021).
- One hard set per exercise near failure. Low-volume sets close to failure still build strength and size (Androulakis-Korakakis et al. 2020; Iversen et al. 2021); failure itself adds little (Refalo et al. 2023), so targets leave about 1 rep.
- Supersets: two small lifts for different muscles (e.g. lateral raise + triceps) are done back to back with one rest after the pair. The time saved gives the main lifts a second set while staying under the session length.
- Exercises marked Avoid (in the exercise page) are never picked automatically.
- Stats counts hard sets per muscle over the last 7 days (main mover 1, helper 0.5) against a 10-sets marker (Schoenfeld et al. 2017 dose-response).
- An exercise moves to its next variation after 12 sessions, after two stalls, or when it outgrows the dumbbells.
- Streak: a Mon-Sun week may have up to 3 rest days.

## Files

index.html, style.css, data.js (exercise library and slots), app.js, sw.js (offline cache: raise VERSION after any change), manifest.webmanifest, icon-*.png. `_tools` is for this PC only (Serve.ps1 test server on port 8767, Make-Icons.ps1).
