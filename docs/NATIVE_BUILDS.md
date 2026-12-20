# Native Builds — Windows EXE (Tauri v2) & Android APK (Capacitor)

PrintCost Pro reuses the exact same React + Vite + Appwrite Cloud codebase across Web, Windows desktop (`.exe` / `.msi`), and Android (`.apk`). Signing in with the same Appwrite account keeps quotes, clients, inventory, printers, and settings synchronized in real time across every device.

## 1. Appwrite Cloud Sync Setup (Required Once)

In your **Appwrite Console → Project → Overview → Platforms**, add both native platforms so CORS/sessions work properly:

1. **Windows Desktop (Tauri v2)**
   - Type: **Web**
   - Hostname: `tauri.localhost`
   - *(Optional dev hostname: `localhost`)*

2. **Android (Capacitor)**
   - Type: **Android** (or Web)
   - Package Name: `com.printcostpro.app`
   - *(If using Web platform CORS for `androidScheme: 'https'`, also add hostname `localhost`.)*

To embed your public Appwrite config into cloud builds, add your `VITE_APPWRITE_*` values under **GitHub Repository → Settings → Secrets and variables → Actions → Variables**. Never put secret API keys in `VITE_*` variables.

## 2. Building via GitHub Actions (No Local Rust / Android Studio Required)

The workflow `.github/workflows/build-native.yml` runs **only on manual trigger**:

1. Open your repository on GitHub → **Actions**.
2. Select **Build Native Apps (Windows EXE & Android APK)**.
3. Click **Run workflow** on branch `main`.
4. Download the generated artifacts when the run completes:
   - `PrintCost-Pro-Windows` (`.exe` NSIS installer + `.msi` installer)
   - `PrintCost-Pro-Android` (`app-debug.apk`)

## 3. Building Locally (Optional)

### Windows EXE / MSI (Tauri v2)
Prerequisites:
- Node.js 22+
- [Rust stable](https://rustup.rs/) (MSVC toolchain) & WebView2 runtime (built into Windows 11)

Commands:
```bash
npm ci
npm run tauri:dev     # Desktop dev window
npm run tauri:build   # Generates NSIS .exe and .msi in src-tauri/target/release/bundle/
```

### Android APK (Capacitor)
Prerequisites:
- Node.js 22+
- JDK 21 & Android Studio / Android SDK (`ANDROID_HOME`)

Commands:
```bash
npm ci
npm install --no-save @capacitor/core@^7 @capacitor/cli@^7 @capacitor/android@^7
npm run android:init   # Run once to generate the android/ folder
npm run android:sync   # Builds dist/ and syncs into android/
npm run android:open   # Opens Android Studio to build or sign a release APK/AAB
```
