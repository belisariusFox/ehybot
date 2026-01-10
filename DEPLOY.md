# Deployment Guide for EhyBot on Hetzner

This guide explains how to deploy the EhyBot platform on a Hetzner server (or any VPS) using Docker.

## Prerequisites

- A server (e.g., Hetzner Cloud CX31 or similar with 40GB+ disk).
- OS: Ubuntu 22.04 LTS or Debian 12 (recommended).
- Domain name pointing to your server IP (optional but recommended).

## 1. Server Setup

SSH into your server:
```bash
ssh root@your-server-ip
```

Update system and install Docker:
```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
```

## 2. Deploy Application

Clone your repository (or copy files via SCP/SFTP) to `/opt/ehybot`.

Create a `.env` file in the `backend` directory:
```bash
cd /opt/ehybot/backend
cp .env.example .env
nano .env
```

**Important `.env` variables:**
- `JWT_SECRET`: Generate a strong random string.
- `DEEPSEEK_API_KEY`: Your DeepSeek API key.
- `CHROMA_URL`: Set to `http://chroma:8000` (Docker service name).
- `POSTGRES_PASSWORD`: Ensure it matches `docker-compose.yml`.

## 3. Start Services

From the root directory (where `docker-compose.yml` is):

```bash
docker compose up -d --build
```

Check status:
```bash
docker compose ps
docker compose logs -f
```

## 4. Resource Management (40GB Disk)

The system includes a cleanup service that monitors the `uploads` directory.
However, for a 40GB server, you should also configure Docker log rotation.

Create/Edit `/etc/docker/daemon.json`:
```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
```
Restart Docker: `systemctl restart docker`

## 5. Access

- **Frontend**: `http://your-server-ip`
- **Backend API**: `http://your-server-ip:3000`

## Troubleshooting

- **Database Connection**: Ensure `DATABASE_URL` in `.env` uses `postgres` as hostname (e.g., `postgresql://postgres:pass@postgres:5432/ehybot`).
- **ChromaDB**: If embeddings fail, check if the `chroma` container is running and accessible.
