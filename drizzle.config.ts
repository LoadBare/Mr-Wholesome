import { defineConfig } from 'drizzle-kit';
import { dbFile } from './src/private/config.js';

export default defineConfig({
    out: './drizzle',
    schema: './src/db/schema.ts',
    dialect: 'sqlite',
    dbCredentials: {
        url: dbFile,
    },
});
