// Exercise library. Equipment: dumbbells, an adjustable bench, bodyweight.
// g  group (push / pull / legs / core)        s  slot it fills in a generated workout
// k  w = weight x reps, b = bodyweight reps, t = timed hold
// r  role: P main compound, S second compound, I isolation (sets the rep range)
// x  dumbbells held (1 or 2)                  u  1 = one side at a time (reps/time per side)
// st starting guess (lb per dumbbell, reps, or seconds)   lo/hi rep range override
// cap reps / seconds where a harder version takes over    nx harder version
// ld timed hold done with weight              f  share of bodyweight moved (bodyweight volume)
// na 1 = never picked automatically (still usable by hand and in templates)
'use strict';
const LIB = [
  // ---------- PUSH ----------
  { id: 'db_bench', n: 'Dumbbell bench press', g: 'push', s: 'chest', r: 'P', x: 2, st: 25, m: 'Chest, front delts, triceps', d: 'Lie flat, dumbbells over the chest. Lower to the sides of the chest with elbows about 45° from the body, then press up.' },
  { id: 'neutral_press', n: 'Neutral-grip press', g: 'push', s: 'chest', r: 'P', x: 2, st: 25, m: 'Chest, triceps', d: 'Bench press with palms facing each other. Easier on the shoulders, a bit more triceps.' },
  { id: 'floor_press', n: 'Dumbbell floor press', g: 'push', s: 'chest', r: 'P', x: 2, st: 25, m: 'Chest, triceps', d: 'Lie on the floor. Lower until the upper arms touch down, pause, press.' },
  { id: 'incline_press', n: 'Incline dumbbell press', g: 'push', s: 'chest2', r: 'S', x: 2, st: 20, m: 'Upper chest, front delts', d: 'Bench at about 30°. Lower to the upper chest, press up over the eyes.' },
  { id: 'low_incline', n: 'Low-incline press', g: 'push', s: 'chest2', r: 'S', x: 2, st: 22.5, m: 'Upper chest', d: 'Bench at the first notch (about 15°). Same path as a flat press.' },
  { id: 'close_press', n: 'Close-grip dumbbell press', g: 'push', s: 'chest2', r: 'S', x: 2, st: 20, m: 'Triceps, inner chest', d: 'Dumbbells touching, elbows tucked. Press from the lower chest.' },
  { id: 'pushup', n: 'Push-up', g: 'push', s: 'chest2', k: 'b', r: 'S', st: 12, cap: 30, nx: 'deficit_pushup', f: .64, m: 'Chest, triceps, core', d: 'Hands under shoulders, body in one line. Chest to the floor, push away.' },
  { id: 'deficit_pushup', n: 'Deficit push-up', g: 'push', s: 'chest2', k: 'b', r: 'S', st: 10, cap: 30, nx: 'decline_pushup', f: .66, m: 'Chest, triceps', d: 'Hands on two dumbbells so the chest sinks below the hands.' },
  { id: 'decline_pushup', n: 'Decline push-up', g: 'push', s: 'chest2', k: 'b', r: 'S', st: 10, cap: 30, f: .7, m: 'Upper chest, shoulders', d: 'Feet on the bench, hands on the floor.' },
  { id: 'db_fly', n: 'Dumbbell fly', g: 'push', s: 'chestiso', r: 'I', x: 2, st: 12.5, m: 'Chest', d: 'Flat bench, soft elbows. Open wide until the chest stretches, hug back together.' },
  { id: 'incline_fly', n: 'Incline fly', g: 'push', s: 'chestiso', r: 'I', x: 2, st: 10, m: 'Upper chest', d: 'Fly on a 30° bench. Keep the elbow angle fixed.' },
  { id: 'squeeze_press', n: 'Squeeze press', g: 'push', s: 'chestiso', r: 'I', x: 2, st: 15, m: 'Chest', d: 'Press the dumbbells hard into each other through the whole rep on a flat bench.' },
  { id: 'seated_ohp', n: 'Seated shoulder press', g: 'push', s: 'shoulder', r: 'P', x: 2, st: 20, m: 'Front and side delts, triceps', d: 'Bench upright, back supported. Press from the shoulders to straight overhead.' },
  { id: 'standing_ohp', n: 'Standing shoulder press', g: 'push', s: 'shoulder', r: 'S', x: 2, st: 17.5, m: 'Delts, triceps, core', d: 'Squeeze glutes and abs. Press overhead without leaning back.' },
  { id: 'arnold_press', n: 'Arnold press', g: 'push', s: 'shoulder', r: 'S', x: 2, st: 15, m: 'Front and side delts', d: 'Start palms facing you at the chin, rotate outward as you press up.' },
  { id: 'one_arm_ohp', n: 'One-arm shoulder press', g: 'push', s: 'shoulder', r: 'S', x: 1, u: 1, st: 20, m: 'Delts, obliques', d: 'Standing, one dumbbell. Press straight up without leaning away.' },
  { id: 'pike_pushup', n: 'Pike push-up', g: 'push', s: 'shoulder', k: 'b', r: 'S', st: 8, cap: 20, f: .5, na: 1, m: 'Shoulders, triceps', d: 'Hips high, head travels toward the floor between the hands.' },
  { id: 'lateral_raise', n: 'Lateral raise', g: 'push', s: 'lateral', r: 'I', x: 2, st: 10, lo: 12, hi: 20, m: 'Side delts', d: 'Lean slightly forward. Raise out to the sides to shoulder height, leading with the elbows.' },
  { id: 'seated_lateral', n: 'Seated lateral raise', g: 'push', s: 'lateral', r: 'I', x: 2, st: 7.5, lo: 12, hi: 20, m: 'Side delts', d: 'Seated on the bench end so you cannot swing.' },
  { id: 'lean_lateral', n: 'Lean-away lateral raise', g: 'push', s: 'lateral', r: 'I', x: 1, u: 1, st: 10, lo: 12, hi: 20, m: 'Side delts', d: 'Hold a door frame and lean away. Raise one arm; tension starts from the bottom.' },
  { id: 'upright_row', n: 'Dumbbell upright row', g: 'push', s: 'lateral', r: 'I', x: 2, st: 15, m: 'Side delts, traps', d: 'Pull the dumbbells up along the body to the lower chest, elbows high and wide.' },
  { id: 'front_raise', n: 'Front raise', g: 'push', s: 'lateral', r: 'I', x: 2, st: 10, na: 1, m: 'Front delts', d: 'Raise in front to eye level, palms down.' },
  { id: 'oh_ext', n: 'Overhead triceps extension', g: 'push', s: 'triceps', r: 'I', x: 1, st: 25, m: 'Triceps (long head)', d: 'Both hands on one dumbbell overhead. Lower behind the head, extend.' },
  { id: 'skull_crusher', n: 'Dumbbell skull crusher', g: 'push', s: 'triceps', r: 'I', x: 2, st: 15, m: 'Triceps', d: 'Lie on the bench, palms in. Bend only at the elbows to lower beside the head.' },
  { id: 'kickback', n: 'Triceps kickback', g: 'push', s: 'triceps', r: 'I', x: 1, u: 1, st: 12.5, m: 'Triceps', d: 'Hand and knee on the bench, upper arm still and level. Straighten the arm back.' },
  { id: 'tate_press', n: 'Tate press', g: 'push', s: 'triceps', r: 'I', x: 2, st: 15, m: 'Triceps', d: 'Lie flat, dumbbells over the chest, elbows out. Lower the ends to the chest by bending the elbows, extend.' },
  { id: 'close_pushup', n: 'Close-grip push-up', g: 'push', s: 'triceps', k: 'b', r: 'I', st: 10, cap: 30, nx: 'diamond_pushup', f: .64, m: 'Triceps, chest', d: 'Hands under the chest, elbows brushing the ribs.' },
  { id: 'diamond_pushup', n: 'Diamond push-up', g: 'push', s: 'triceps', k: 'b', r: 'I', st: 8, cap: 30, f: .64, m: 'Triceps', d: 'Thumbs and index fingers touching under the chest.' },
  { id: 'bench_dip', n: 'Bench dip', g: 'push', s: 'triceps', k: 'b', r: 'I', st: 12, cap: 30, f: .5, na: 1, m: 'Triceps', d: 'Hands on the bench edge behind you. Lower until the elbows reach 90°.' },

  // ---------- PULL ----------
  { id: 'one_arm_row', n: 'One-arm dumbbell row', g: 'pull', s: 'row', r: 'P', x: 1, u: 1, st: 35, m: 'Lats, mid back, biceps', d: 'Knee and hand on the bench, back flat. Pull the dumbbell toward the hip.' },
  { id: 'chest_row', n: 'Chest-supported row', g: 'pull', s: 'row', r: 'P', x: 2, st: 25, m: 'Mid back, lats, rear delts', d: 'Chest down on a 30° bench. Row both dumbbells to the ribs, pause.' },
  { id: 'bent_row', n: 'Bent-over row', g: 'pull', s: 'row', r: 'P', x: 2, st: 30, m: 'Back, lats', d: 'Hinge to about 45°, back flat. Row to the stomach.' },
  { id: 'pullover', n: 'Dumbbell pullover', g: 'pull', s: 'back2', r: 'S', x: 1, st: 25, lo: 10, hi: 15, m: 'Lats, chest', d: 'Lie on the bench, one dumbbell over the chest. Lower behind the head with long arms, pull back.' },
  { id: 'kroc_row', n: 'Kroc row', g: 'pull', s: 'back2', r: 'S', x: 1, u: 1, st: 40, lo: 12, hi: 20, m: 'Lats, upper back, grip', d: 'Heavy one-arm row for high reps. A little body movement is fine; control the lowering.' },
  { id: 'wide_row', n: 'Wide chest-supported row', g: 'pull', s: 'back2', r: 'S', x: 2, st: 20, m: 'Upper back, rear delts', d: 'Chest on the incline bench, elbows flared. Pull to the upper chest.' },
  { id: 'gorilla_row', n: 'Gorilla row', g: 'pull', s: 'back2', r: 'S', x: 2, u: 1, st: 30, m: 'Back, core', d: 'Wide stance, hinged over, dumbbells on the floor. Alternate rows, keep the hips square.' },
  { id: 'renegade_row', n: 'Renegade row', g: 'pull', s: 'back2', r: 'S', x: 2, u: 1, st: 20, na: 1, m: 'Back, core', d: 'Push-up position on the dumbbells. Row one at a time without twisting.' },
  { id: 'rear_fly', n: 'Rear delt fly', g: 'pull', s: 'reardelt', r: 'I', x: 2, st: 10, lo: 12, hi: 20, m: 'Rear delts, upper back', d: 'Bent over, soft elbows. Open the arms out wide, pinkies leading.' },
  { id: 'prone_fly', n: 'Incline rear fly', g: 'pull', s: 'reardelt', r: 'I', x: 2, st: 7.5, lo: 12, hi: 20, m: 'Rear delts', d: 'Chest on an incline bench. Raise the arms out to the sides.' },
  { id: 'rear_row', n: 'Rear delt row', g: 'pull', s: 'reardelt', r: 'I', x: 2, st: 15, m: 'Rear delts, upper back', d: 'Chest-supported. Row with elbows out at shoulder height.' },
  { id: 'y_raise', n: 'Incline Y raise', g: 'pull', s: 'reardelt', r: 'I', x: 2, st: 5, lo: 12, hi: 20, m: 'Lower traps, rear delts', d: 'Chest on an incline bench, thumbs up. Raise into a Y.' },
  { id: 't_raise', n: 'Incline T raise', g: 'pull', s: 'reardelt', r: 'I', x: 2, st: 5, lo: 12, hi: 20, na: 1, m: 'Mid traps, rear delts', d: 'Chest on an incline bench. Raise straight out into a T, squeeze the shoulder blades.' },
  { id: 'ext_rotation', n: 'Side-lying external rotation', g: 'pull', s: 'reardelt', r: 'I', x: 1, u: 1, st: 5, lo: 12, hi: 20, na: 1, m: 'Rotator cuff', d: 'Lie on your side, elbow at 90° pinned to the ribs. Rotate the forearm up.' },
  { id: 'snow_angel', n: 'Reverse snow angel', g: 'pull', s: 'reardelt', k: 'b', r: 'I', st: 12, cap: 25, na: 1, m: 'Upper back', d: 'Face down, arms off the floor. Sweep from the hips to overhead and back.' },
  { id: 'db_curl', n: 'Dumbbell curl', g: 'pull', s: 'biceps', r: 'I', x: 2, st: 15, lo: 8, hi: 12, m: 'Biceps', d: 'Palms up, elbows by the sides. Curl without swinging.' },
  { id: 'incline_curl', n: 'Incline curl', g: 'pull', s: 'biceps', r: 'I', x: 2, st: 12.5, lo: 8, hi: 12, m: 'Biceps (long head)', d: 'Lean back on a 45° bench, arms hanging behind. Curl, keep the elbows back.' },
  { id: 'hammer_curl', n: 'Hammer curl', g: 'pull', s: 'biceps2', r: 'I', x: 2, st: 17.5, m: 'Brachialis, forearms', d: 'Palms facing in the whole rep.' },
  { id: 'spider_curl', n: 'Spider curl', g: 'pull', s: 'biceps2', r: 'I', x: 2, st: 12.5, m: 'Biceps (short head)', d: 'Chest on an incline bench, arms hang straight down. Curl up.' },
  { id: 'zottman_curl', n: 'Zottman curl', g: 'pull', s: 'biceps2', r: 'I', x: 2, st: 12.5, m: 'Biceps, forearms', d: 'Curl up palms up, rotate at the top, lower slowly palms down.' },
  { id: 'conc_curl', n: 'Concentration curl', g: 'pull', s: 'biceps2', r: 'I', x: 1, u: 1, st: 15, m: 'Biceps', d: 'Seated, elbow braced on the inner thigh.' },
  { id: 'cross_hammer', n: 'Cross-body hammer curl', g: 'pull', s: 'biceps2', r: 'I', x: 1, u: 1, st: 17.5, m: 'Brachialis', d: 'Curl across the body toward the opposite shoulder.' },
  { id: 'reverse_curl', n: 'Reverse curl', g: 'pull', s: 'biceps2', r: 'I', x: 2, st: 12.5, m: 'Forearms, brachialis', d: 'Palms down curl.' },
  { id: 'shrug', n: 'Dumbbell shrug', g: 'pull', s: 'traps', r: 'I', x: 2, st: 40, m: 'Upper traps', d: 'Stand tall, lift the shoulders to the ears, pause, lower slowly.' },
  { id: 'farmer_hold', n: 'Farmer hold', g: 'pull', s: 'traps', k: 't', ld: 1, x: 2, st: 45, t0: 30, cap: 60, m: 'Grip, traps, core', d: 'Heaviest dumbbells you can hold at your sides. Stand tall, shoulders back.' },
  { id: 'wrist_curl', n: 'Wrist curl', g: 'pull', s: 'traps', r: 'I', x: 2, st: 15, lo: 12, hi: 20, na: 1, m: 'Forearm flexors', d: 'Forearms on the thighs, palms up. Curl the wrists only.' },
  { id: 'rev_wrist_curl', n: 'Reverse wrist curl', g: 'pull', s: 'traps', r: 'I', x: 2, st: 7.5, lo: 12, hi: 20, na: 1, m: 'Forearm extensors', d: 'Forearms on the thighs, palms down. Lift the backs of the hands.' },

  // ---------- LEGS ----------
  { id: 'goblet_squat', n: 'Goblet squat', g: 'legs', s: 'squat', r: 'P', x: 1, st: 35, lo: 8, hi: 15, nx: 'front_squat', m: 'Quads, glutes', d: 'One dumbbell held at the chest. Sit down between the heels, chest up.' },
  { id: 'front_squat', n: 'Dumbbell front squat', g: 'legs', s: 'squat', r: 'P', x: 2, st: 30, lo: 8, hi: 15, m: 'Quads, glutes, upper back', d: 'Dumbbells resting on the shoulders, elbows up. Squat to depth.' },
  { id: 'db_squat', n: 'Dumbbell squat', g: 'legs', s: 'squat', r: 'P', x: 2, st: 35, lo: 8, hi: 15, m: 'Quads, glutes', d: 'Dumbbells at the sides. Squat as deep as you can keep the back flat.' },
  { id: 'heel_goblet', n: 'Heels-up goblet squat', g: 'legs', s: 'squat', r: 'P', x: 1, st: 30, lo: 8, hi: 15, na: 1, m: 'Quads', d: 'Heels on a small wedge or plates. Stay upright, knees travel forward.' },
  { id: 'squat_jump', n: 'Squat jump', g: 'legs', s: 'squat', k: 'b', r: 'S', st: 10, cap: 20, na: 1, f: .9, m: 'Quads, glutes, power', d: 'Quarter squat and jump as high as possible. Land softly.' },
  { id: 'db_rdl', n: 'Romanian deadlift', g: 'legs', s: 'hinge', r: 'P', x: 2, st: 35, lo: 8, hi: 15, nx: 'sl_rdl', m: 'Hamstrings, glutes', d: 'Soft knees, push the hips back. Dumbbells slide down the thighs to mid-shin, then stand.' },
  { id: 'db_deadlift', n: 'Dumbbell deadlift', g: 'legs', s: 'hinge', r: 'P', x: 2, st: 40, lo: 8, hi: 15, m: 'Glutes, hamstrings, back', d: 'Dumbbells beside the feet. Back flat, push the floor away.' },
  { id: 'sl_rdl', n: 'Single-leg RDL', g: 'legs', s: 'hinge', r: 'S', x: 1, u: 1, st: 25, lo: 8, hi: 15, m: 'Hamstrings, glutes, balance', d: 'Stand on one leg, dumbbell in the opposite hand. Hinge until the torso is near level.' },
  { id: 'suitcase_dl', n: 'Suitcase deadlift', g: 'legs', s: 'hinge', r: 'S', x: 1, u: 1, st: 40, lo: 8, hi: 15, na: 1, m: 'Glutes, obliques', d: 'One dumbbell at your side. Deadlift without leaning toward it.' },
  { id: 'good_morning', n: 'Dumbbell good morning', g: 'legs', s: 'hinge', r: 'S', x: 1, st: 20, lo: 10, hi: 15, na: 1, m: 'Hamstrings, lower back', d: 'Dumbbell held at the chest. Hinge with soft knees until the back is near level.' },
  { id: 'bulgarian', n: 'Bulgarian split squat', g: 'legs', s: 'single', r: 'S', x: 2, u: 1, st: 20, m: 'Quads, glutes', d: 'Rear foot on the bench. Drop the back knee straight down, drive up through the front foot.' },
  { id: 'reverse_lunge', n: 'Reverse lunge', g: 'legs', s: 'single', r: 'S', x: 2, u: 1, st: 25, m: 'Glutes, quads', d: 'Step back into a lunge, back knee near the floor. Push back up.' },
  { id: 'step_up', n: 'Step-up', g: 'legs', s: 'single', r: 'S', x: 2, u: 1, st: 20, m: 'Quads, glutes', d: 'Foot fully on the bench. Drive up with the top leg, don\'t push off the back foot.' },
  { id: 'split_squat', n: 'Split squat', g: 'legs', s: 'single', r: 'S', x: 2, u: 1, st: 25, m: 'Quads, glutes', d: 'Long stance, both feet on the floor. Lower straight down.' },
  { id: 'walking_lunge', n: 'Walking lunge', g: 'legs', s: 'single', r: 'S', x: 2, u: 1, st: 25, na: 1, m: 'Quads, glutes', d: 'Lunge forward step after step.' },
  { id: 'lateral_lunge', n: 'Lateral lunge', g: 'legs', s: 'single', r: 'S', x: 1, u: 1, st: 25, m: 'Adductors, glutes', d: 'Step wide to one side and sit the hips back over that leg, other leg straight.' },
  { id: 'cossack', n: 'Cossack squat', g: 'legs', s: 'single', k: 'b', r: 'S', u: 1, st: 8, cap: 20, na: 1, f: .8, m: 'Adductors, quads', d: 'Wide stance. Shift down onto one leg, the other leg straight with toes up.' },
  { id: 'wall_sit', n: 'Wall sit', g: 'legs', s: 'single', k: 't', st: 45, cap: 120, na: 1, m: 'Quads', d: 'Back flat on the wall, thighs level with the floor.' },
  { id: 'sissy_squat', n: 'Sissy squat', g: 'legs', s: 'single', k: 'b', r: 'I', st: 8, cap: 25, na: 1, f: .7, m: 'Quads', d: 'Hold a wall. Rise onto the toes and lean back as the knees travel forward.' },
  { id: 'hip_thrust', n: 'Dumbbell hip thrust', g: 'legs', s: 'glute', r: 'S', x: 1, st: 45, lo: 10, hi: 20, m: 'Glutes', d: 'Upper back on the bench, dumbbell on the hips. Drive the hips up, chin tucked, pause.' },
  { id: 'glute_bridge', n: 'Dumbbell glute bridge', g: 'legs', s: 'glute', r: 'S', x: 1, st: 45, lo: 12, hi: 20, m: 'Glutes', d: 'Back on the floor, dumbbell on the hips. Squeeze up and hold a second.' },
  { id: 'sl_hip_thrust', n: 'Single-leg hip thrust', g: 'legs', s: 'glute', k: 'b', r: 'S', u: 1, st: 10, cap: 25, f: .6, m: 'Glutes', d: 'Upper back on the bench, one foot down, other knee up. Drive through the heel.' },
  { id: 'frog_pump', n: 'Frog pump', g: 'legs', s: 'glute', k: 'b', r: 'I', st: 20, cap: 50, na: 1, f: .4, m: 'Glutes', d: 'On your back, soles together, knees out. Short fast bridges.' },
  { id: 'leg_curl', n: 'Dumbbell leg curl', g: 'legs', s: 'ham', r: 'I', x: 1, st: 10, m: 'Hamstrings', d: 'Face down on the bench, dumbbell between the feet. Curl the heels toward the glutes.' },
  { id: 'slider_curl', n: 'Towel leg curl', g: 'legs', s: 'ham', k: 'b', r: 'I', st: 10, cap: 25, f: .4, m: 'Hamstrings', d: 'On your back, heels on a towel on a smooth floor. Lift the hips, pull the heels in.' },
  { id: 'sl_bridge', n: 'Single-leg glute bridge', g: 'legs', s: 'ham', k: 'b', r: 'I', u: 1, st: 12, cap: 30, f: .5, m: 'Glutes, hamstrings', d: 'On your back, one leg up. Bridge through the planted heel.' },
  { id: 'calf_raise', n: 'Standing calf raise', g: 'legs', s: 'calf', r: 'I', x: 2, st: 35, lo: 12, hi: 20, nx: 'sl_calf', m: 'Calves', d: 'Balls of the feet on a step. Full stretch at the bottom, pause at the top.' },
  { id: 'sl_calf', n: 'Single-leg calf raise', g: 'legs', s: 'calf', r: 'I', x: 1, u: 1, st: 25, lo: 12, hi: 20, m: 'Calves', d: 'One foot on a step, dumbbell in the same hand. Full range.' },
  { id: 'seated_calf', n: 'Seated calf raise', g: 'legs', s: 'calf', r: 'I', x: 2, st: 35, lo: 12, hi: 20, m: 'Calves (soleus)', d: 'Seated, toes on a plate, dumbbells on the knees. Lift the heels.' },
  { id: 'tib_raise', n: 'Tibialis raise', g: 'legs', s: 'calf', k: 'b', r: 'I', st: 15, cap: 40, na: 1, m: 'Shins', d: 'Back on a wall, heels forward. Lift the toes as high as you can.' },

  // ---------- CORE ----------
  { id: 'plank', n: 'Plank', g: 'core', s: 'core', k: 't', st: 30, cap: 90, nx: 'long_plank', m: 'Abs, core', d: 'Forearms down, body in one line. Squeeze the glutes, ribs down.' },
  { id: 'long_plank', n: 'Long-lever plank', g: 'core', s: 'core', k: 't', st: 20, cap: 60, m: 'Abs', d: 'Plank with the elbows further forward than the shoulders. Much harder.' },
  { id: 'side_plank', n: 'Side plank', g: 'core', s: 'core', k: 't', u: 1, st: 25, cap: 60, nx: 'copenhagen', m: 'Obliques', d: 'On one forearm, hips high, body straight.' },
  { id: 'copenhagen', n: 'Copenhagen plank', g: 'core', s: 'core', k: 't', u: 1, st: 15, cap: 45, m: 'Adductors, obliques', d: 'Side plank with the top leg on the bench, bottom leg hanging.' },
  { id: 'hollow_hold', n: 'Hollow hold', g: 'core', s: 'core', k: 't', st: 20, cap: 60, m: 'Abs', d: 'Lower back pressed down, arms and legs long and just off the floor.' },
  { id: 'superman', n: 'Superman hold', g: 'core', s: 'core', k: 't', st: 20, cap: 60, na: 1, m: 'Lower back, glutes', d: 'Face down, lift arms and legs off the floor and hold.' },
  { id: 'suitcase_hold', n: 'Suitcase hold', g: 'core', s: 'core', k: 't', ld: 1, x: 1, u: 1, st: 35, t0: 30, cap: 45, m: 'Obliques, grip', d: 'One heavy dumbbell at your side. Stand perfectly straight.' },
  { id: 'dead_bug', n: 'Dead bug', g: 'core', s: 'core', k: 'b', u: 1, st: 8, cap: 20, m: 'Abs', d: 'On your back, arms up, knees at 90°. Lower the opposite arm and leg slowly, back flat.' },
  { id: 'bird_dog', n: 'Bird dog', g: 'core', s: 'core', k: 'b', u: 1, st: 10, cap: 20, na: 1, m: 'Lower back, glutes', d: 'On hands and knees. Reach the opposite arm and leg long, pause.' },
  { id: 'crunch', n: 'Weighted crunch', g: 'core', s: 'core', r: 'I', x: 1, st: 15, m: 'Abs', d: 'On the floor, dumbbell on the chest. Curl the ribs toward the hips.' },
  { id: 'leg_raise', n: 'Lying leg raise', g: 'core', s: 'core', k: 'b', st: 10, cap: 25, m: 'Lower abs', d: 'Lie on the bench holding behind your head. Raise straight legs, lower slowly.' },
  { id: 'knee_tuck', n: 'Bench knee tuck', g: 'core', s: 'core', k: 'b', st: 12, cap: 30, na: 1, m: 'Abs', d: 'Sit on the bench end, lean back. Pull the knees in, extend.' },
  { id: 'v_up', n: 'V-up', g: 'core', s: 'core', k: 'b', st: 8, cap: 25, na: 1, m: 'Abs', d: 'From flat, raise arms and legs to meet over the hips.' },
  { id: 'russian_twist', n: 'Russian twist', g: 'core', s: 'core', r: 'I', x: 1, u: 1, st: 12.5, na: 1, m: 'Obliques', d: 'Seated, feet up, lean back. Rotate the dumbbell side to side.' },
  { id: 'woodchop', n: 'Dumbbell woodchop', g: 'core', s: 'core', r: 'I', x: 1, u: 1, st: 12.5, na: 1, m: 'Obliques', d: 'Move the dumbbell diagonally from outside the hip to above the opposite shoulder.' },
  { id: 'bicycle', n: 'Bicycle crunch', g: 'core', s: 'core', k: 'b', u: 1, st: 15, cap: 30, na: 1, m: 'Abs, obliques', d: 'Elbow toward the opposite knee, other leg long. Slow.' },
];

// Slots per day, most important first. When time runs short the last ones go.
const SLOTS = {
  push: ['chest', 'shoulder', 'chest2', 'lateral', 'triceps', 'chestiso', 'core'],
  pull: ['row', 'back2', 'reardelt', 'biceps', 'biceps2', 'traps', 'core'],
  legs: ['squat', 'hinge', 'single', 'glute', 'calf', 'ham', 'core'],
};
// Which core exercise each day starts with.
const CORE_START = { push: 'plank', pull: 'dead_bug', legs: 'side_plank' };

// Supersets: slots done back to back with one rest after the pair. They work different
// muscles, so neither set suffers and rest time is roughly halved.
const PAIRS = {
  push: [['lateral', 'triceps'], ['chestiso', 'core']],
  pull: [['reardelt', 'biceps'], ['traps', 'core']],
  legs: [['glute', 'calf'], ['ham', 'core']],
};

// Hard sets credited to each muscle (1 = main mover, .5 = helper), by slot.
const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'];
const SLOT_MU = {
  chest: { chest: 1, triceps: .5, shoulders: .5 }, chest2: { chest: 1, triceps: .5, shoulders: .5 }, chestiso: { chest: 1 },
  shoulder: { shoulders: 1, triceps: .5 }, lateral: { shoulders: 1 }, triceps: { triceps: 1 },
  row: { back: 1, biceps: .5 }, back2: { back: 1, biceps: .5 }, reardelt: { shoulders: 1, back: .5 },
  biceps: { biceps: 1 }, biceps2: { biceps: 1 }, traps: { back: 1 },
  squat: { quads: 1, glutes: .5 }, hinge: { hamstrings: 1, glutes: 1 }, single: { quads: 1, glutes: 1 },
  glute: { glutes: 1, hamstrings: .5 }, ham: { hamstrings: 1 }, calf: { calves: 1 }, core: { core: 1 },
};
const EX_MU = {
  pullover: { back: 1, chest: .5 }, farmer_hold: { back: .5, core: .5 }, close_press: { triceps: 1, chest: .5 },
  wrist_curl: {}, rev_wrist_curl: {}, reverse_curl: { biceps: .5 }, tib_raise: {}, superman: { core: 1, back: .5 },
  wall_sit: { quads: 1 }, sissy_squat: { quads: 1 }, upright_row: { shoulders: 1, back: .5 },
};
