import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import db from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
    try {
        console.log('Running migration to add ai_provider...');
        const migrationSql = readFileSync(join(__dirname, 'migrations/001_add_ai_provider.sql'), 'utf-8');
        await db.query(migrationSql);
        console.log('✅ Migration applied successfully');
        process.exit(0);
    } catch (error) {
        console.error('❌ Migration failed:', error);
        process.exit(1);
    }
}

runMigration();
