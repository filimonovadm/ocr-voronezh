import { getDriver } from './db/client';
import { execQuery } from './db/helpers';

const TABLES = ['bookings', 'trainer_reviews', 'sessions', 'subscriptions', 'payments',
  'family_members', 'news', 'push_tokens', 'trainers', 'venues', 'users', 'cities'];

async function cleanup(): Promise<void> {
  const driver = await getDriver();

  for (const table of TABLES) {
    try {
      await execQuery(driver, `DELETE FROM ${table};`);
      console.log(`Cleared ${table}`);
    } catch (e) {
      console.error(`Failed to clear ${table}:`, (e as Error).message);
    }
  }

  console.log('\nCleanup complete!');
  process.exit(0);
}

cleanup().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
