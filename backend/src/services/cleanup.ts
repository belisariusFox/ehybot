import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads');
const MAX_FILE_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours (for temp files if any)
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Run every hour

export function startCleanupTask() {
    // Initial run
    runCleanup();

    // Schedule
    setInterval(runCleanup, CLEANUP_INTERVAL_MS);
}

function runCleanup() {
    console.log('🧹 Running cleanup task...');

    // Example: Clean up temporary uploads if you had a temp dir
    // For now, we just log disk usage of uploads folder
    checkDiskUsage();
}

function checkDiskUsage() {
    if (!fs.existsSync(UPLOAD_DIR)) return;

    try {
        const files = fs.readdirSync(UPLOAD_DIR);
        let totalSize = 0;

        files.forEach(file => {
            const filePath = path.join(UPLOAD_DIR, file);
            const stats = fs.statSync(filePath);
            totalSize += stats.size;
        });

        const sizeMB = (totalSize / (1024 * 1024)).toFixed(2);
        console.log(`📊 Uploads directory size: ${sizeMB} MB (${files.length} files)`);

        // Alert if size is too large (e.g. > 10GB)
        if (totalSize > 10 * 1024 * 1024 * 1024) {
            console.warn('⚠️ WARNING: Uploads directory exceeds 10GB!');
        }
    } catch (error) {
        console.error('Error checking disk usage:', error);
    }
}
