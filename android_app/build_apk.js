const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const GRADLE_BAT = 'D:\\android-p2p-share\\.gradle_bin\\gradle-8.7\\bin\\gradle.bat';
const JAVA_HOME = 'C:\\Program Files\\Java\\jdk-23';
const ANDROID_HOME = 'D:\\WUDownloadCache';

const distDir = path.join(__dirname, '..', 'frontend', 'dist');
const wwwDir = path.join(__dirname, 'app', 'src', 'main', 'assets', 'www');

if (!fs.existsSync(distDir)) {
  console.error('Frontend dist directory missing. Run npm run build in frontend/ first.');
  process.exit(1);
}

if (fs.existsSync(wwwDir)) {
  fs.rmSync(wwwDir, { recursive: true, force: true });
}
fs.cpSync(distDir, wwwDir, { recursive: true });
console.log('Synced frontend/dist -> android_app/app/src/main/assets/www');

const env = {
  ...process.env,
  JAVA_HOME,
  ANDROID_HOME,
  ANDROID_SDK_ROOT: ANDROID_HOME,
};

const result = spawnSync(GRADLE_BAT, ['assembleDebug', '--no-daemon', '--stacktrace'], {
  cwd: __dirname,
  env,
  stdio: 'inherit',
  shell: true,
});

const apkPath = path.join(__dirname, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (result.status === 0 && fs.existsSync(apkPath)) {
  const destApk = path.join(__dirname, '..', 'Resilient.apk');
  fs.copyFileSync(apkPath, destApk);
  const sizeMb = (fs.statSync(destApk).size / (1024 * 1024)).toFixed(2);
  console.log(`APK built successfully: ${destApk} (${sizeMb} MB)`);
} else {
  console.error('Gradle build failed with code:', result.status);
  process.exit(result.status || 1);
}
