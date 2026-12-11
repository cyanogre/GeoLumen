#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Define ANDROID_HOME con la ruta del SDK de Android}"
bt="$ANDROID_HOME/build-tools/36.0.0"
jar="$ANDROID_HOME/platforms/android-36/android.jar"
src="$PWD/app/src/main"
dest="$PWD/build"
mkdir -p "$dest"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir classes
sed 's#<manifest xmlns#<manifest package="es.cyanogre.vericasa" xmlns#' "$src/AndroidManifest.xml" > AndroidManifest.xml
"$bt/aapt2" compile --dir "$src/res" -o res.zip
"$bt/aapt2" link -I "$jar" --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 36 --version-code 2 --version-name 0.2.0 -A "$src/assets" -o base.apk res.zip
compiler=(javac -source 8 -target 8)
if [[ -n "${ECJ_JAR:-}" ]]; then compiler=(java -jar "$ECJ_JAR" -1.8 -proc:none); fi
"${compiler[@]}" -encoding UTF-8 -bootclasspath "$jar" -d classes "$src/java/es/cyanogre/vericasa/MainActivity.java"
"$bt/d8" --min-api 26 --lib "$jar" --output . classes/es/cyanogre/vericasa/*.class
zip -q -j base.apk classes.dex
"$bt/zipalign" -f -p 4 base.apk aligned.apk
key="$HOME/.android/vericasa-debug.keystore"
mkdir -p "$HOME/.android"
if [[ ! -f "$key" ]]; then
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Android Debug,O=Android,C=ES'
fi
"$bt/apksigner" sign --ks "$key" --ks-pass pass:android --out "$dest/VeriCasa-debug.apk" aligned.apk
"$bt/apksigner" verify --verbose "$dest/VeriCasa-debug.apk"
