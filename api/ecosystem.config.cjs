// PM2 process file. From the api/ folder:
//   npm ci && npm run build
//   pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'ignite-portal-api',
      cwd: __dirname,
      script: 'dist/main.js',
      // One process: the SQLite index and the in-memory rate limiter are per-process.
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
      },
      max_memory_restart: '400M',
      kill_timeout: 10000,
      restart_delay: 3000,
      exp_backoff_restart_delay: 200,
      time: true,
    },
  ],
};
