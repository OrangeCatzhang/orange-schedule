// Electron 44 downloads its runtime on first use (not during npm ci).
const { execFileSync } = require('node:child_process');
const path = require('node:path');
require('electron');
if (process.platform === 'win32') {
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
    path.join(__dirname, 'build-native.ps1')], { stdio: 'inherit' });
}
