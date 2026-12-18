import bcrypt from 'bcryptjs';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from './db/client';
import { optStr, optJson, optUint32 } from './db/params';

async function seed(): Promise<void> {
  // The seed creates demo accounts with a known password (password123).
  // Never run it against production unless explicitly forced.
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    console.error('Refusing to seed: NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=true to override.');
    process.exit(1);
  }

  const driver = await getDriver();
  const now = Date.now();
  const passwordHash = await bcrypt.hash('password123', 10);

  // Fixed UUIDs so seed is fully idempotent (UPSERT by PK)
  const adminId = '00000001-0000-0000-0000-000000000001';
  const userId1 = '00000001-0000-0000-0000-000000000002';
  const trainerUserId = '00000001-0000-0000-0000-000000000003';
  const athleteUserId = '00000001-0000-0000-0000-000000000004';
  const trainerId1 = '00000002-0000-0000-0000-000000000001';
  const trainerId2 = '00000002-0000-0000-0000-000000000002';
  const venueId1 = '00000003-0000-0000-0000-000000000001';
  const venueId2 = '00000003-0000-0000-0000-000000000002';
  const venueId3 = '00000003-0000-0000-0000-000000000003';
  const venueId4 = '00000003-0000-0000-0000-000000000004';

  const cities = [
    { id: '00000004-0000-0000-0000-000000000001', name: 'Воронеж', tz: 'Europe/Moscow' },
  ];

  await driver.tableClient.withSession(async (session) => {
    for (const city of cities) {
      await session.executeQuery(
        'UPSERT INTO cities (id, name, timezone, is_active) VALUES ($id, $name, $tz, $active);',
        { $id: TypedValues.utf8(city.id), $name: TypedValues.utf8(city.name), $tz: TypedValues.utf8(city.tz), $active: TypedValues.bool(true) }
      );
    }
    console.log('Cities seeded');

    for (const [uid, email, name, role, level] of [
      [adminId, 'admin@heroleague.ru', 'Администратор', 'admin', 'advanced'],
      [userId1, 'user@example.com', 'Иван Петров', 'athlete', 'beginner'],
      [trainerUserId, 'trainer@heroleague.ru', 'Алексей Смирнов', 'trainer', 'advanced'],
      [athleteUserId, 'athlete@example.com', 'Мария Кузнецова', 'athlete', 'beginner'],
    ]) {
      await session.executeQuery(
        `UPSERT INTO users (id, email, phone, password_hash, name, city, level, avatar_url, role, created_at, updated_at)
         VALUES ($id, $email, $phone, $hash, $name, $city, $level, $avatar, $role, $now, $now);`,
        {
          $id: TypedValues.utf8(uid as string),
          $email: TypedValues.utf8(email as string),
          $phone: optStr(null),
          $hash: TypedValues.utf8(passwordHash),
          $name: TypedValues.utf8(name as string),
          $city: TypedValues.utf8('Воронеж'),
          $level: TypedValues.utf8(level as string),
          $avatar: optStr(null),
          $role: TypedValues.utf8(role as string),
          $now: TypedValues.uint64(now),
        }
      );
    }
    console.log('Users seeded');

    await session.executeQuery(
      'UPSERT INTO venues (id, name, city, address, lat, lng, photos, created_at) VALUES ($id, $name, $city, $addr, $lat, $lng, $photos, $now);',
      { $id: TypedValues.utf8(venueId1), $name: TypedValues.utf8('Стадион Труд'), $city: TypedValues.utf8('Воронеж'), $addr: TypedValues.utf8('ул. Ворошилова, 14'), $lat: TypedValues.double(51.6608), $lng: TypedValues.double(39.2003), $photos: optJson('[]'), $now: TypedValues.uint64(now) }
    );
    await session.executeQuery(
      'UPSERT INTO venues (id, name, city, address, lat, lng, photos, created_at) VALUES ($id, $name, $city, $addr, $lat, $lng, $photos, $now);',
      { $id: TypedValues.utf8(venueId2), $name: TypedValues.utf8('Центральный парк'), $city: TypedValues.utf8('Воронеж'), $addr: TypedValues.utf8('ул. Никитинская, 1'), $lat: TypedValues.double(51.6680), $lng: TypedValues.double(39.1843), $photos: optJson('[]'), $now: TypedValues.uint64(now) }
    );
    await session.executeQuery(
      'UPSERT INTO venues (id, name, city, address, lat, lng, photos, created_at) VALUES ($id, $name, $city, $addr, $lat, $lng, $photos, $now);',
      { $id: TypedValues.utf8(venueId3), $name: TypedValues.utf8('Лайтфит'), $city: TypedValues.utf8('Воронеж'), $addr: TypedValues.utf8('Ленинский проспект, 172Д, Зал №1'), $lat: TypedValues.double(51.6423), $lng: TypedValues.double(39.2695), $photos: optJson('[]'), $now: TypedValues.uint64(now) }
    );
    await session.executeQuery(
      'UPSERT INTO venues (id, name, city, address, lat, lng, photos, created_at) VALUES ($id, $name, $city, $addr, $lat, $lng, $photos, $now);',
      { $id: TypedValues.utf8(venueId4), $name: TypedValues.utf8('СОК Олимпик'), $city: TypedValues.utf8('Воронеж'), $addr: TypedValues.utf8('Московский проспект, 150'), $lat: TypedValues.double(51.7096), $lng: TypedValues.double(39.1706), $photos: optJson('[]'), $now: TypedValues.uint64(now) }
    );
    console.log('Venues seeded');

    for (const [tid, tuid, tname, bio, specs, titles] of [
      [trainerId1, trainerUserId, 'Алексей Смирнов', 'Мастер спорта по лёгкой атлетике. 10 лет тренерского опыта.', JSON.stringify(['running', 'triathlon', 'crossfit']), JSON.stringify(['Мастер спорта', 'IAAF Level 2'])],
      [trainerId2, adminId, 'Мария Ковалёва', 'Специалист по функциональному тренингу и OCR.', JSON.stringify(['functional', 'ocr', 'strength']), JSON.stringify(['CrossFit Level 2'])],
    ]) {
      await session.executeQuery(
        `UPSERT INTO trainers (id, user_id, name, bio, city, specializations, titles, photo_url, rating, reviews_count, is_active, created_at)
         VALUES ($id, $uid, $name, $bio, $city, $specs, $titles, $photo, $rating, $cnt, $active, $now);`,
        {
          $id: TypedValues.utf8(tid as string),
          $uid: TypedValues.utf8(tuid as string),
          $name: TypedValues.utf8(tname as string),
          $bio: TypedValues.utf8(bio as string),
          $city: TypedValues.utf8('Воронеж'),
          $specs: TypedValues.json(specs as string),
          $titles: TypedValues.json(titles as string),
          $photo: optStr(null),
          $rating: TypedValues.double(4.8),
          $cnt: TypedValues.uint32(0),
          $active: TypedValues.bool(true),
          $now: TypedValues.uint64(now),
        }
      );
    }
    console.log('Trainers seeded');

    const sessionTemplates = [
      { title: 'Утренняя пробежка', disc: 'running', diff: 'beginner', type: 'group', trainer: trainerId1, venue: venueId2, price: 1000 },
      { title: 'OCR Тренировка', disc: 'ocr', diff: 'intermediate', type: 'group', trainer: trainerId2, venue: venueId1, price: 1000 },
      { title: 'Функциональный тренинг', disc: 'functional', diff: 'advanced', type: 'group', trainer: trainerId2, venue: venueId1, price: 1500 },
      { title: 'Триатлон: базовая подготовка', disc: 'triathlon', diff: 'intermediate', type: 'group', trainer: trainerId1, venue: venueId2, price: 1200 },
      { title: 'Персональная тренировка', disc: 'running', diff: 'beginner', type: 'personal', trainer: trainerId1, venue: venueId2, price: 3000 },
    ];
    for (let i = 0; i < sessionTemplates.length; i++) {
      const s = sessionTemplates[i];
      const startTime = now + (i + 1) * 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000;
      const sessionId = `00000005-0000-0000-0000-00000000000${i + 1}`;
      await session.executeQuery(
        `UPSERT INTO sessions (id, type, discipline, difficulty, trainer_id, venue_id, title, description,
         start_time, duration_minutes, capacity, spots_taken, city, price, status, created_at)
         VALUES ($id, $type, $disc, $diff, $tid, $vid, $title, $desc, $start, $dur, $cap, $taken, $city, $price, $status, $now);`,
        {
          $id: TypedValues.utf8(sessionId),
          $type: TypedValues.utf8(s.type),
          $disc: TypedValues.utf8(s.disc),
          $diff: TypedValues.utf8(s.diff),
          $tid: TypedValues.utf8(s.trainer),
          $vid: TypedValues.utf8(s.venue),
          $title: TypedValues.utf8(s.title),
          $desc: optStr(null),
          $start: TypedValues.uint64(startTime),
          $dur: TypedValues.uint32(90),
          $cap: TypedValues.uint32(20),
          $taken: TypedValues.uint32(Math.floor(Math.random() * 10)),
          $city: TypedValues.utf8('Воронеж'),
          $price: TypedValues.uint64(s.price),
          $status: TypedValues.utf8('active'),
          $now: TypedValues.uint64(now),
        }
      );
    }
    console.log('Sessions seeded');

    await session.executeQuery(
      `UPSERT INTO subscriptions (id, user_id, type, name, level, status, balance, starts_at, expires_at, created_at)
       VALUES ($id, $uid, $type, $name, $level, $status, $balance, $starts, $expires, $now);`,
      {
        $id: TypedValues.utf8('00000006-0000-0000-0000-000000000001'),
        $uid: TypedValues.utf8(userId1),
        $type: TypedValues.utf8('monthly'),
        $name: TypedValues.utf8('Стандарт 8'),
        $level: TypedValues.utf8('standard'),
        $status: TypedValues.utf8('active'),
        $balance: TypedValues.uint32(8),
        $starts: TypedValues.uint64(now),
        $expires: TypedValues.uint64(now + 30 * 24 * 60 * 60 * 1000),
        $now: TypedValues.uint64(now),
      }
    );
    console.log('Subscriptions seeded');

    const newsItems = [
      { id: '00000007-0000-0000-0000-000000000001', title: 'Новый сезон тренировок', body: 'Открываем новый сезон! Присоединяйтесь к нашим тренировкам.', type: 'announcement' },
      { id: '00000007-0000-0000-0000-000000000002', title: 'OCR Гонка Героев 2026', body: 'Регистрация на главную гонку сезона уже открыта!', type: 'event' },
      { id: '00000007-0000-0000-0000-000000000003', title: 'Советы по питанию', body: 'Правильное питание до и после тренировки — ключ к результату.', type: 'article' },
    ];
    for (const item of newsItems) {
      const pub = now - 3 * 24 * 60 * 60 * 1000;
      await session.executeQuery(
        'UPSERT INTO news (id, title, body, image_url, type, city, published_at, created_at) VALUES ($id, $title, $body, $img, $type, $city, $pub, $now);',
        {
          $id: TypedValues.utf8(item.id),
          $title: TypedValues.utf8(item.title),
          $body: TypedValues.utf8(item.body),
          $img: optStr(null),
          $type: TypedValues.utf8(item.type),
          $city: optStr(null),
          $pub: TypedValues.uint64(pub),
          $now: TypedValues.uint64(now),
        }
      );
    }
    console.log('News seeded');

    const familyMemberId1 = '00000008-0000-0000-0000-000000000001';
    const familyMemberId2 = '00000008-0000-0000-0000-000000000002';
    for (const [fmId, fmName, fmRel, fmBirthYear] of [
      [familyMemberId1, 'Артём Петров', 'Сын', 2016],
      [familyMemberId2, 'Мария Петрова', 'Дочь', 2019],
    ] as const) {
      await session.executeQuery(
        `UPSERT INTO family_members (id, owner_user_id, member_user_id, full_name, relationship, birth_year, created_at)
         VALUES ($id, $owner, $member, $name, $rel, $by, $now);`,
        {
          $id: TypedValues.utf8(fmId),
          $owner: TypedValues.utf8(userId1),
          $member: TypedValues.utf8(''),
          $name: TypedValues.utf8(fmName),
          $rel: optStr(fmRel),
          $by: optUint32(fmBirthYear),
          $now: TypedValues.uint64(now),
        }
      );
    }
    console.log('Family members seeded');

    const familyBookingId = '00000009-0000-0000-0000-000000000001';
    const firstSessionId = '00000005-0000-0000-0000-000000000001';
    await session.executeQuery(
      `UPSERT INTO bookings (id, user_id, session_id, booker_user_id, status, payment_id, rating, review, guest_name, guest_phone, family_member_id, created_at)
       VALUES ($id, $uid, $sid, $booker, $status, NULL, NULL, NULL, NULL, NULL, $fmid, $now);`,
      {
        $id: TypedValues.utf8(familyBookingId),
        $uid: TypedValues.utf8(userId1),
        $sid: TypedValues.utf8(firstSessionId),
        $booker: TypedValues.utf8(userId1),
        $status: TypedValues.utf8('booked'),
        $fmid: TypedValues.optional(TypedValues.utf8(familyMemberId1)),
        $now: TypedValues.uint64(now),
      }
    );
    console.log('Family booking seeded');
  });

  console.log('\nSeed complete!');
  console.log('Admin: admin@heroleague.ru / password123');
  console.log('User:  user@example.com / password123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
