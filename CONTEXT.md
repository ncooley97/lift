# Lift

A gym workout tracker. Each lifter uses it independently: everything a lifter builds or logs is theirs alone and never visible to another lifter.

## Language

### Planning

**Exercise**:
A named movement, such as "Back Squat", in one lifter's own list, reused across every workout of theirs that includes it. Its history spans all of those workouts.
_Avoid_: Lift, movement

**Target**:
The prescribed work for an exercise in a workout: a number of sets and a range, such as 4 x 4-6. The range is counted in reps, seconds or steps, and can be per side.
_Avoid_: Scheme, prescription

**Planned Exercise**:
One entry in a workout: an exercise paired with its target, in a set order, with an optional setup cue ("bench ~45 deg"). Setup details live in the cue, not in the exercise name, so the exercise keeps one history.
_Avoid_: Workout exercise, line, row

**Workout**:
A labelled, ordered list of planned exercises, such as "D1 Crunch" or "Push 2". A gym-specific version of a day is its own workout.
_Avoid_: Day, routine, template, tab

**Program**:
An ordered rotation of workouts. Its **next up** workout is the one after the most recently finished one in that program, wrapping around to the start.
_Avoid_: Plan, split, block

### Logging

**Lifter**:
A person using the app, identified by a name on the phone and, once sync is on, by their sign-in email. A lifter owns every exercise, workout, program and session they create; lifters never see each other's data.
_Avoid_: User, account, profile, household

**Session**:
One lifter's performance of one workout, from start to finish.
_Avoid_: Workout (for the performed instance), log, day

**Logged Set**:
One set recorded during a session: a weight and a number of reps.
_Avoid_: Entry, result

**Note**:
Free text a lifter attaches to an exercise in a session, for anything a logged set can't hold (band color, grip failure, form cues).
_Avoid_: Comment
