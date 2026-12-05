# Lift

A gym workout tracker for two lifters who share workouts and programs and each log their own results.

## Language

### Planning

**Exercise**:
A named movement, such as "Back Squat", reused across every workout that includes it. Its history is shared wherever it appears.
_Avoid_: Lift, movement

**Target**:
The prescribed work for an exercise in a workout: a number of sets and a rep range, such as 4 x 4-6.
_Avoid_: Scheme, prescription

**Planned Exercise**:
One entry in a workout: an exercise paired with its target, in a set order.
_Avoid_: Workout exercise, line, row

**Workout**:
A labelled, ordered list of planned exercises, such as "D1 Crunch" or "Push 2". A gym-specific version of a day is its own workout.
_Avoid_: Day, routine, template, tab

**Program**:
An ordered rotation of workouts. The next workout is the one after the most recently finished one, wrapping around to the start.
_Avoid_: Plan, split, block

### Logging

**Lifter**:
A person who logs sessions. Lifters share workouts and programs but keep separate logs.
_Avoid_: User, account, profile

**Session**:
One lifter's performance of one workout, from start to finish.
_Avoid_: Workout (for the performed instance), log, day

**Logged Set**:
One set recorded during a session: a weight and a number of reps.
_Avoid_: Entry, result

**Note**:
Free text a lifter attaches to an exercise in a session, for anything a logged set can't hold (band color, grip failure, form cues).
_Avoid_: Comment
