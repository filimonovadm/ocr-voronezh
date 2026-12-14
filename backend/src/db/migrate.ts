import { getDriver } from './client';

const tables: Record<string, string> = {
  cities: `
    CREATE TABLE cities (
      id Utf8,
      name Utf8 NOT NULL,
      timezone Utf8 NOT NULL,
      is_active Bool NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  users: `
    CREATE TABLE users (
      id Utf8,
      email Utf8,
      phone Utf8,
      password_hash Utf8 NOT NULL,
      name Utf8 NOT NULL,
      city Utf8,
      level Utf8,
      avatar_url Utf8,
      role Utf8 NOT NULL,
      created_at Uint64 NOT NULL,
      updated_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  // Binary blob storage for user avatars, keyed 1:1 by user id. Kept separate from `users`
  // (which only stores the public avatar_url pointer) so the image bytes never appear in
  // normal `users` row scans/selects. Served via GET /api/users/:id/avatar (see routes/users.ts).
  user_avatars: `
    CREATE TABLE user_avatars (
      user_id Utf8,
      mime Utf8 NOT NULL,
      data String NOT NULL,
      updated_at Uint64 NOT NULL,
      PRIMARY KEY (user_id)
    );
  `,
  trainers: `
    CREATE TABLE trainers (
      id Utf8,
      user_id Utf8 NOT NULL,
      name Utf8 NOT NULL,
      bio Utf8,
      city Utf8 NOT NULL,
      specializations Json,
      titles Json,
      photo_url Utf8,
      rating Double,
      reviews_count Uint32,
      is_active Bool NOT NULL,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  trainer_reviews: `
    CREATE TABLE trainer_reviews (
      id Utf8,
      trainer_id Utf8 NOT NULL,
      user_id Utf8 NOT NULL,
      rating Uint8 NOT NULL,
      comment Utf8,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  venues: `
    CREATE TABLE venues (
      id Utf8,
      name Utf8 NOT NULL,
      city Utf8 NOT NULL,
      address Utf8 NOT NULL,
      lat Double,
      lng Double,
      photos Json,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  sessions: `
    CREATE TABLE sessions (
      id Utf8,
      type Utf8 NOT NULL,
      discipline Utf8 NOT NULL,
      difficulty Utf8 NOT NULL,
      trainer_id Utf8 NOT NULL,
      venue_id Utf8 NOT NULL,
      title Utf8 NOT NULL,
      description Utf8,
      start_time Uint64 NOT NULL,
      duration_minutes Uint32 NOT NULL,
      capacity Uint32 NOT NULL,
      spots_taken Uint32 NOT NULL,
      city Utf8 NOT NULL,
      price Uint64 NOT NULL,
      status Utf8 NOT NULL,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  bookings: `
    CREATE TABLE bookings (
      id Utf8,
      user_id Utf8 NOT NULL,
      session_id Utf8 NOT NULL,
      booker_user_id Utf8 NOT NULL,
      status Utf8 NOT NULL,
      payment_id Utf8,
      rating Uint8,
      review Utf8,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  subscriptions: `
    CREATE TABLE subscriptions (
      id Utf8,
      user_id Utf8 NOT NULL,
      type Utf8 NOT NULL,
      name Utf8 NOT NULL,
      level Utf8 NOT NULL,
      status Utf8 NOT NULL,
      balance Uint32 NOT NULL,
      starts_at Uint64 NOT NULL,
      expires_at Uint64 NOT NULL,
      frozen_at Uint64,
      frozen_until Uint64,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  payments: `
    CREATE TABLE payments (
      id Utf8,
      user_id Utf8 NOT NULL,
      booking_id Utf8,
      amount Uint64 NOT NULL,
      currency Utf8 NOT NULL,
      method Utf8 NOT NULL,
      status Utf8 NOT NULL,
      yookassa_payment_id Utf8,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  family_members: `
    CREATE TABLE family_members (
      id Utf8,
      owner_user_id Utf8 NOT NULL,
      member_user_id Utf8 NOT NULL,
      relationship Utf8,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  news: `
    CREATE TABLE news (
      id Utf8,
      title Utf8 NOT NULL,
      body Utf8 NOT NULL,
      image_url Utf8,
      type Utf8 NOT NULL,
      city Utf8,
      published_at Uint64 NOT NULL,
      created_at Uint64 NOT NULL,
      source_id Utf8,
      PRIMARY KEY (id)
    );
  `,
  push_tokens: `
    CREATE TABLE push_tokens (
      id Utf8,
      user_id Utf8 NOT NULL,
      token Utf8 NOT NULL,
      platform Utf8 NOT NULL,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (id)
    );
  `,
  // 152-FZ consent log. Append-only: never UPDATE/DELETE rows here (see backend/src/services/consents.ts).
  // PK leads with subject_key (high-entropy) to avoid hot partitions; no secondary index needed since
  // every read is a range scan on the subject_key prefix. See .agent/tasks/consent/handoff.md.
  user_consents: `
    CREATE TABLE user_consents (
      subject_key Utf8,
      consent_type Utf8,
      event_at Uint64,
      event_id Utf8,
      action Utf8 NOT NULL,
      doc_code Utf8 NOT NULL,
      doc_version Utf8 NOT NULL,
      doc_hash Utf8 NOT NULL,
      ui_text_hash Utf8,
      actor_user_id Utf8,
      actor_kind Utf8 NOT NULL,
      channel Utf8 NOT NULL,
      ip Utf8,
      user_agent Utf8,
      expires_at Uint64 NOT NULL,
      source_ref Utf8,
      created_at Uint64 NOT NULL,
      PRIMARY KEY (subject_key, consent_type, event_at, event_id)
    );
  `,
};

async function main(): Promise<void> {
  const driver = await getDriver();

  await driver.queryClient.do({
    fn: async (session) => {
      for (const [name, ddl] of Object.entries(tables)) {
        try {
          const result = await session.execute({ text: ddl.trim() });
          for await (const _ of result.resultSets) { void _; }
          await result.opFinished;
          console.log(`Table '${name}' created`);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          if (message.includes('already exists') || message.includes('AlreadyExists') || message.includes('path exist') || message.includes('Table name conflict') || message.includes('name conflict')) {
            console.log(`Table '${name}' already exists, skipping`);
          } else {
            throw err;
          }
        }
      }

      const alterStatements = [
        'ALTER TABLE news ADD COLUMN source_id Utf8;',
        'ALTER TABLE news ADD COLUMN author_id Utf8;',
        'ALTER TABLE bookings ADD COLUMN guest_name Utf8;',
        'ALTER TABLE bookings ADD COLUMN guest_phone Utf8;',
        'ALTER TABLE sessions ADD COLUMN recurrence_id Utf8;',
        'ALTER TABLE sessions ADD COLUMN recurrence_rule Utf8;',
        'ALTER TABLE users ADD COLUMN oauth_provider Utf8;',
        'ALTER TABLE users ADD COLUMN oauth_id Utf8;',
        'ALTER TABLE family_members ADD COLUMN full_name Utf8;',
        'ALTER TABLE family_members ADD COLUMN birth_year Uint32;',
        'ALTER TABLE bookings ADD COLUMN family_member_id Utf8;',
        'ALTER TABLE sessions ADD COLUMN cancelled_at Uint64;',
      ];
      for (const alter of alterStatements) {
        try {
          const result = await session.execute({ text: alter });
          for await (const _ of result.resultSets) { void _; }
          await result.opFinished;
          console.log(`ALTER OK: ${alter}`);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          if (message.includes('already exists') || message.includes('AlreadyExists') || message.includes('column') || message.includes('Duplicate')) {
            console.log(`ALTER skipped (already applied): ${alter}`);
          } else {
            console.warn(`ALTER warning: ${message}`);
          }
        }
      }
    },
  });

  console.log('Migration complete');
  process.exit(0);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
