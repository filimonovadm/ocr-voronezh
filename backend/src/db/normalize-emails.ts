import { TypedValues } from 'ydb-sdk';
import { getDriver } from './client';
import { queryRows, execQuery } from './helpers';
import { normalizeEmail } from '../utils/email';

const SCAN_LIMIT = 5000;

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply') && process.env.DRY_RUN !== '1';
  const force = args.includes('--force');

  const driver = await getDriver();
  const rows = await queryRows(driver,
    `SELECT id, email, name, role FROM users WHERE email IS NOT NULL LIMIT ${SCAN_LIMIT};`
  );

  const users: UserRow[] = rows.map((row) => ({
    id: String(row.id),
    email: String(row.email),
    name: row.name != null ? String(row.name) : '',
    role: row.role != null ? String(row.role) : '',
  }));

  const byNormalized = new Map<string, UserRow[]>();
  for (const user of users) {
    const normalized = normalizeEmail(user.email);
    if (!normalized) continue;
    const group = byNormalized.get(normalized);
    if (group) group.push(user);
    else byNormalized.set(normalized, [user]);
  }

  const collisions = [...byNormalized.entries()].filter(([, group]) => group.length > 1);
  for (const [normalized, group] of collisions) {
    console.log(`COLLISION on "${normalized}":`);
    for (const user of group) {
      console.log(`  id=${user.id} email=${user.email} name=${user.name} role=${user.role}`);
    }
  }

  const pending = users.filter((user) => {
    const normalized = normalizeEmail(user.email);
    return normalized !== undefined && normalized !== user.email;
  });

  for (const user of pending) {
    console.log(`${apply ? 'UPDATE' : 'WOULD UPDATE'} id=${user.id}: "${user.email}" -> "${normalizeEmail(user.email)}"`);
  }

  if (!apply) {
    console.log(`\nDry run (no writes). Pass --apply to persist changes.`);
    console.log(`Scanned: ${users.length} | Would change: ${pending.length} | Changed: 0 | Collision groups: ${collisions.length}`);
    process.exit(0);
  }

  if (collisions.length > 0 && !force) {
    console.error(`\nAborted: ${collisions.length} collision group(s) found — lowercasing would make e-mail login ambiguous.`);
    console.error('Resolve the duplicates listed above, or re-run with --apply --force to proceed anyway.');
    process.exit(1);
  }

  let changed = 0;
  for (const user of pending) {
    const normalized = normalizeEmail(user.email);
    if (!normalized) continue;
    await execQuery(driver,
      'UPDATE users SET email = $email, updated_at = $updated_at WHERE id = $id;',
      {
        $email: TypedValues.utf8(normalized),
        $updated_at: TypedValues.uint64(Date.now()),
        $id: TypedValues.utf8(user.id),
      }
    );
    changed += 1;
  }

  console.log(`\nScanned: ${users.length} | Would change: ${pending.length} | Changed: ${changed} | Collision groups: ${collisions.length}`);
  process.exit(0);
}

main().catch((err) => {
  console.error('Email normalization failed:', err);
  process.exit(1);
});
