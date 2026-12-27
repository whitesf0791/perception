# Gym Log

Native Android workout tracker (Kotlin, Jetpack Compose, Material 3). Requires Android 8.0 or later.

- **Workout**: start empty or from a routine; adjust weight, reps and sets; tick off sets as you go.
- **Exercises**: 897 exercises grouped by target muscle, with search, equipment filters, favorites and your own additions.
- **History**: every finished workout, with repeat and save-as-routine; per-exercise history and best set.
- **Health**: preventive-care guidance for men of your age.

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
- [MyHealthfinder API v4](https://odphp.health.gov/myhealthfinder): U.S. Department of Health and Human Services.
  Free, no key.
