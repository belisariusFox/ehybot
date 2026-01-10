// PM2 Ecosystem config per produzione

module.exports = {
  apps: [
    {
      name: 'ehybot-backend',
      script: 'src/server.ts',
      interpreter: 'tsx',
      instances: 1, // 1 istanza per 2GB RAM
      exec_mode: 'fork',
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_file: './logs/pm2-combined.log',
      time: true,
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 4000,
    },
  ],
};


