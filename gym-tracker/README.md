# Gym Log

Native Android workout tracker (Kotlin, Jetpack Compose, Material 3). Requires Android 8.0 or later.

- **Workout**: start empty, from one of 12 ready-made routines, or from your own; adjust weight, reps and sets; tick off sets as you go.
- **Builder**: generates a full workout from sex assigned at birth, height, weight, experience, goal, target muscles, equipment and time.
  Suggested weights are estimates until an exercise has been logged, then follow your results. See `data/Generator.kt`.
- **Follow along**: during a workout a bar shows the current set, logs it, adjusts weight and reps, and counts down the rest.
  The rest timer is also a notification and ends on time with the phone locked.
- **Exercises**: 897 exercises grouped by target muscle on a body map. Common ones have start/halfway diagrams that
  color in the main muscles and animate at the right tempo, three short steps and the most common mistake. Includes search, equipment filters, favorites and your own additions.
- **History**: every finished workout, with edit, repeat and save-as-routine; personal bests are marked.
- **Progress**: sets per week by muscle, and for each exercise a chart, personal bests and every logged workout.
- **Backup**: export everything to a JSON file and import it on any phone (Profile tab). Importing only adds what is missing.
- **Health**: preventive-care guidance for your age and sex assigned at birth.

Workouts are stored on the phone. The only network request is the Health tab's, which sends age and sex to health.gov.

## Build

Needs JDK 17+ and the Android SDK (platform 36). Set `sdk.dir` in `local.properties`, or open this folder in Android Studio.

    ./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
    ./gradlew testDebugUnitTest    # also writes screenshots to app/build/screenshots

`app/debug.keystore` is checked in on purpose: Android installs an update over the existing app, keeping its data,
only when both have the same signature. It is not a secret. Use a private key before distributing the app.

## Data sources

- [Free Exercise DB](https://github.com/yuhonas/free-exercise-db): public domain (Unlicense). Bundled without its
  images, whose copyright status is unclear.
- [react-native-body-highlighter](https://www.npmjs.com/package/react-native-body-highlighter): body map outlines, MIT
  (`app/src/main/assets/body-LICENSE.txt`).
- Exercise diagrams are original, drawn by the app from poses in `data/Movements.kt`. To give another exercise a diagram,
  add its ID to `data/Illustrations.kt`.
- [MyHealthfinder API v4](https://odphp.health.gov/myhealthfinder): U.S. Department of Health and Human Services.
  Free, no key.
