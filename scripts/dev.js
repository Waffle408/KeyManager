const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const root = path.resolve(__dirname, "..");
const vite = spawn("npx", ["vite"], { cwd: root, stdio: "inherit", shell: true });

function waitForServer(url, maxAttempts = 30) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tryReq = () => {
      attempts++;
      const req = http.get(url, (res) => {
        resolve();
      });
      req.on("error", () => {
        if (attempts >= maxAttempts) return reject(new Error("Vite dev server did not start"));
        setTimeout(tryReq, 500);
      });
    };
    tryReq();
  });
}

const DEV_URL = "http://127.0.0.1:5173";

waitForServer(DEV_URL)
  .then(() => {
    const electron = spawn(
      "npx",
      ["electron", "."],
      {
        cwd: root,
        stdio: "inherit",
        shell: true,
        env: { ...process.env, VITE_DEV_SERVER_URL: DEV_URL }
      }
    );
    electron.on("close", (code) => {
      vite.kill();
      process.exit(code ?? 0);
    });
  })
  .catch((err) => {
    console.error(err.message);
    vite.kill();
    process.exit(1);
  });

process.on("SIGINT", () => {
  vite.kill();
  process.exit(0);
});
