/**
 * Ensures the API dev port is not blocked by an orphaned previous dev server
 * instance from this project before nodemon starts.
 */
'use strict';

const { execSync } = require('child_process');
const net = require('net');
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const port = parseInt(process.env.PORT, 10) || 5000;

function isPortOpen(p) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once('error', (err) => resolve(err.code === 'EADDRINUSE'))
      .once('listening', () => {
        tester.close(() => resolve(false));
      })
      .listen(p);
  });
}

async function main() {
  const inUse = await isPortOpen(port);
  if (!inUse) return;

  if (process.platform === 'win32') {
    try {
      const psCmd = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique`;
      const out = execSync(`powershell -NoProfile -Command "${psCmd}"`, { encoding: 'utf8' }).trim();
      const pids = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

      for (const pid of pids) {
        if (pid === String(process.pid)) continue;
        const cmdLine = execSync(
          `powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine"`,
          { encoding: 'utf8' }
        ).trim();

        if (cmdLine.includes('server.js')) {
          console.log(`[predev] Stopping stale API server on port ${port} (PID ${pid})...`);
          execSync(`powershell -NoProfile -Command "Stop-Process -Id ${pid} -Force -ErrorAction SilentlyContinue"`);
        }
      }

      // Wait briefly for OS to release socket
      for (let i = 0; i < 10; i++) {
        if (!(await isPortOpen(port))) break;
        await new Promise((r) => setTimeout(r, 300));
      }
    } catch (_err) {
      // Ignore cleanup errors; server.js also handles EADDRINUSE gracefully
    }
  }
}

main();
