"""Builds the website's direct downloads in website/downloads/:

  HTH.apk               the release APK (build it first: flutter build apk --release)
  HTH-extension.zip     the Chrome extension, ready to unzip and "Load unpacked"

Run from the repo root after rebuilding the app or changing the extension:
  py -3.11 web-shared/make_downloads.py

The files are large, so website/downloads/ is not committed to git.
"""
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "website" / "downloads"
APK = ROOT / "mobile" / "build" / "app" / "outputs" / "flutter-apk" / "app-release.apk"
EXT = ROOT / "extension"
SKIP = {"README.md", "package.json"}


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)

    # The extension's shared files must match web-shared/ before zipping.
    subprocess.run(["node", str(ROOT / "web-shared" / "sync.mjs")], check=True)

    if APK.exists():
        shutil.copyfile(APK, OUT / "HTH.apk")
        print(f"HTH.apk  {APK.stat().st_size / 1e6:.0f} MB")
    else:
        print("No release APK found. Build it from mobile/: flutter build apk --release", file=sys.stderr)

    zpath = OUT / "HTH-extension.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(EXT.rglob("*")):
            if f.is_file() and f.name not in SKIP:
                # Everything inside one folder, so unzipping gives "HTH-extension/".
                z.write(f, Path("HTH-extension") / f.relative_to(EXT))
    print(f"HTH-extension.zip  {zpath.stat().st_size / 1e3:.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
