# HTH Android app

The Flutter app for HTH. In a shopping app, tap **Share → HTH** on a product. HTH then:

- reads that product's reviews on your phone
- looks for the same product on other shops
- gives you a plain-words verdict with the reasons behind it

From the result you can also check the price, ask a question about the product, watch it for price drops or new problems, and share a verdict picture. The **"Got a problem after buying?"** helper on Home turns a complaint (English or Hinglish) into your rights, the next step, and a ready-to-send email.

Reviews are read in a hidden web view through your own session. HTH never signs in or solves "are you human" checks for you. Those pages are shown to you instead.

See the [root README](../README.md) for the full project, and [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) for how it works.

## Where things are

| Folder | What's there |
|---|---|
| `lib/features/reviews/` | Share target, link parser, page reader, cross-shop search, result screen, Ask, price card, watchlist |
| `lib/features/resolve/` | Complaint and escalation helper |
| `lib/features/account/`, `intro/`, `home/` | Sign-in, first-run help, Home |
| `assets/extract.js` | The review reader that runs inside the web view |
| `assets/review_selectors.json` | Bundled page selectors (the backend serves newer ones) |
| `assets/demo/` | Real collected products for offline demo mode |
| `test/` | Widget and unit tests |

## Run it

You need the Flutter SDK, Android Studio, and **JDK 17**. Use Android Studio's bundled `jbr`, not a newer system JDK. Run every command from this `mobile/` folder.

```powershell
flutter pub get
flutter run
```

The app talks to the live backend at `https://hth-backend-5q9g.onrender.com`. To use a backend running on your laptop from the Android emulator instead:

```powershell
flutter run --dart-define=API_URL=http://10.0.2.2:8000
```

Run the tests:

```powershell
flutter test
```

## Build the APK

```powershell
flutter build apk --release
```

The APK is written to `build/app/outputs/flutter-apk/app-release.apk`. To offer it through the website's download button, attach it to a GitHub Release as `HTH.apk` (`py -3.11 web-shared/make_downloads.py` from the repo root makes that copy).

The release build is currently signed with the debug key, so it's fine for sideloading but not for the Play Store. For a store release, create your own keystore and set it up in `android/key.properties`. Never commit the keystore or `key.properties`.

## Demo mode

Home → settings (top right) → **Demo mode** shows real products that were analysed earlier and bundled in the APK. It works offline.
