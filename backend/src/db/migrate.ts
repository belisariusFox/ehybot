import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import db from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Tabella per tracciare migrazioni eseguite
async function ensureMigrationsTable() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT NOW()
    )
  `);
}

// Verifica se una migrazione è già stata applicata
async function isMigrationApplied(version: string): Promise<boolean> {
  const result = await db.query(
    'SELECT 1 FROM schema_migrations WHERE version = $1',
    [version]
  );
  return result.rows.length > 0;
}

// Marca una migrazione come applicata
async function markMigrationApplied(version: string) {
  await db.query(
    'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
    [version]
  );
}

async function migrate() {
  try {
    console.log('🔄 Starting database migrations...\n');
    
    // 1. Crea tabella per tracciare migrazioni
    await ensureMigrationsTable();
    
    // 2. Applica schema.sql (solo se non esiste già)
    const schemaExists = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'users'
      )
    `);
    
    if (!schemaExists.rows[0].exists) {
      console.log('📋 Creating initial schema...');
      const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
      await db.query(schema);
      console.log('✅ Initial schema created\n');
    } else {
      console.log('✅ Schema already exists\n');
    }
    
    // 3. Applica migrazioni in ordine
    const migrationsDir = join(__dirname, 'migrations');
    const migrationFiles = readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort(); // Ordina per nome (001, 002, ...)
    
    for (const file of migrationFiles) {
      const version = file.replace('.sql', '');
      
      if (await isMigrationApplied(version)) {
        console.log(`⏭️  Migration ${version} already applied`);
        continue;
      }
      
      console.log(`🔄 Applying migration ${version}...`);
      const migrationSql = readFileSync(join(migrationsDir, file), 'utf-8');
      
      // Esegui in transazione
      await db.query('BEGIN');
      try {
        await db.query(migrationSql);
        await markMigrationApplied(version);
        await db.query('COMMIT');
        console.log(`✅ Migration ${version} applied successfully\n`);
      } catch (error: any) {
        await db.query('ROLLBACK');
        throw error;
      }
    }
    
    // 4. Verifica che tutte le colonne necessarie esistano (safety check)
    console.log('🔍 Verifying required columns...');
    const requiredColumns = [
      { table: 'companies', column: 'ai_provider' },
      { table: 'documents', column: 'has_embeddings' },
      { table: 'crawled_pages', column: 'has_embeddings' },
    ];
    
    for (const { table, column } of requiredColumns) {
      const result = await db.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.columns 
          WHERE table_name = $1 AND column_name = $2
        )
      `, [table, column]);
      
      if (!result.rows[0].exists) {
        console.warn(`⚠️  Column ${table}.${column} missing - this may cause errors`);
      } else {
        console.log(`✅ ${table}.${column} exists`);
      }
    }
    
    console.log('\n✅ All migrations completed successfully!');
    process.exit(0);
  } catch (error: any) {
    console.error('❌ Migration failed:', error.message);
    console.error(error);
    process.exit(1);
  }
}

migrate();
