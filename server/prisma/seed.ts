import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function daysFromNow(n: number, hour = 22) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function main() {
  console.log('🌱 Seeding F Bar by FTV...');

  // ---- Staff & admin users ----
  const staff = [
    { phone: '+919000000001', name: 'Admin', role: 'ADMIN' as const },
    { phone: '+919000000002', name: 'Manager Riya', role: 'MANAGER' as const },
    { phone: '+919000000003', name: 'Waiter Sameer', role: 'WAITER' as const },
    { phone: '+919000000004', name: 'Bartender Karan', role: 'BARTENDER' as const },
    { phone: '+919000000005', name: 'Bouncer Vikram', role: 'BOUNCER' as const },
    { phone: '+919000000006', name: 'Aisha (Gold member)', role: 'CUSTOMER' as const },
  ];
  for (const s of staff) {
    await prisma.user.upsert({ where: { phone: s.phone }, create: s, update: { role: s.role } });
  }
  await prisma.user.update({
    where: { phone: '+919000000006' },
    data: { coins: 5400, lifetimeCoins: 5400, tier: 'GOLD' },
  });

  // ---- Settings ----
  await prisma.setting.upsert({
    where: { key: 'happyHour' },
    create: { key: 'happyHour', value: { enabled: true, start: '18:00', end: '20:00' } },
    update: { value: { enabled: true, start: '18:00', end: '20:00' } },
  });
  await prisma.setting.upsert({
    where: { key: 'weekendDeposit' },
    create: { key: 'weekendDeposit', value: 500 },
    update: { value: 500 },
  });

  // ---- Menu ----
  const menu: Record<string, { name: string; price: number; desc: string; veg?: boolean; abv?: number; best?: boolean; special?: boolean; hh?: number }[]> = {
    Cocktails: [
      { name: 'FTV Signature Martini', price: 650, desc: 'Gold-dusted gin martini', best: true, abv: 22, hh: 450 },
      { name: 'Koregaon Sour', price: 550, desc: 'Whiskey, citrus, egg white', abv: 18, hh: 400 },
      { name: 'Smoked Old Fashioned', price: 750, desc: 'Bourbon, applewood smoke', best: true, abv: 35, special: true },
    ],
    Mocktails: [
      { name: 'Virgin Mojito', price: 300, desc: 'Mint, lime, soda', veg: true, hh: 200 },
      { name: 'Passion Cooler', price: 350, desc: 'Passion fruit, citrus', veg: true },
    ],
    'Beer & Spirits': [
      { name: 'Craft Lager (Pint)', price: 400, desc: 'Local craft on tap', abv: 5, hh: 300 },
      { name: 'Single Malt 30ml', price: 900, desc: 'Aged 12 years', abv: 43 },
    ],
    Wine: [{ name: 'Sula Brut (Glass)', price: 600, desc: 'Sparkling, crisp', abv: 12 }],
    Food: [
      { name: 'Truffle Fries', price: 450, desc: 'Parmesan, truffle oil', veg: true, best: true },
      { name: 'Tandoori Wings', price: 500, desc: 'Smoky, spiced', abv: 0 },
      { name: 'Paneer Tikka', price: 480, desc: 'Char-grilled', veg: true },
    ],
    Shisha: [{ name: 'Double Apple Shisha', price: 800, desc: 'Classic flavour', special: true }],
    Desserts: [{ name: 'Molten Chocolate', price: 350, desc: 'Warm lava cake', veg: true }],
  };

  let order = 0;
  for (const [catName, items] of Object.entries(menu)) {
    const cat = await prisma.menuCategory.upsert({
      where: { slug: catName.toLowerCase().replace(/[^a-z]+/g, '-') },
      create: { name: catName, slug: catName.toLowerCase().replace(/[^a-z]+/g, '-'), sortOrder: order++ },
      update: {},
    });
    for (const it of items) {
      const existing = await prisma.menuItem.findFirst({ where: { name: it.name, categoryId: cat.id } });
      if (existing) continue;
      await prisma.menuItem.create({
        data: {
          categoryId: cat.id,
          name: it.name,
          description: it.desc,
          price: it.price,
          isVeg: it.veg ?? false,
          alcoholPercent: it.abv,
          isBestseller: it.best ?? false,
          isSpecial: it.special ?? false,
          happyHourPrice: it.hh,
        },
      });
    }
  }

  // ---- Tables ----
  const tableDefs = [
    { number: 'T1', type: 'REGULAR' as const, zone: 'MAIN_FLOOR' as const, cap: 4, x: 60, y: 60 },
    { number: 'T2', type: 'REGULAR' as const, zone: 'MAIN_FLOOR' as const, cap: 4, x: 180, y: 60 },
    { number: 'B1', type: 'BAR_SEATING' as const, zone: 'BAR_SIDE' as const, cap: 2, x: 60, y: 200 },
    { number: 'B2', type: 'BAR_SEATING' as const, zone: 'BAR_SIDE' as const, cap: 2, x: 160, y: 200 },
    { number: 'TR1', type: 'TERRACE' as const, zone: 'TERRACE' as const, cap: 6, x: 320, y: 80 },
    { number: 'V1', type: 'VIP' as const, zone: 'STAGE_VIEW' as const, cap: 8, x: 320, y: 220, minSpend: 5000 },
  ];
  for (const t of tableDefs) {
    await prisma.table.upsert({
      where: { number: t.number },
      create: { number: t.number, type: t.type, zone: t.zone, capacity: t.cap, posX: t.x, posY: t.y, minSpend: t.minSpend },
      update: {},
    });
  }

  // ---- Events ----
  const eventDefs = [
    {
      name: 'Saturday Sessions feat. DJ NOVA',
      category: 'DJ_NIGHT' as const,
      startsAt: daysFromNow(3),
      featured: true,
      performer: 'DJ NOVA',
      bio: 'House & techno headliner touring across India.',
      dress: 'Smart Casual',
      flyer: 'https://images.unsplash.com/photo-1571266028243-e4733b0f3f9c?w=1200',
      photo: 'https://images.unsplash.com/photo-1493676304819-0d7a8d026dcf?w=400',
    },
    {
      name: 'Ladies Night — Diamonds & Disco',
      category: 'LADIES_NIGHT' as const,
      startsAt: daysFromNow(5),
      performer: 'DJ Maya',
      bio: 'Disco, retro & commercial sets.',
      dress: 'Glam / Disco',
      flyer: 'https://images.unsplash.com/photo-1545128485-c400e7702796?w=1200',
      photo: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=400',
    },
    {
      name: 'Bollywood Theme Party',
      category: 'THEME_PARTY' as const,
      startsAt: daysFromNow(10),
      performer: 'DJ Arjun',
      bio: 'Bollywood bangers all night.',
      dress: 'Bollywood Glam',
      flyer: 'https://images.unsplash.com/photo-1574391884720-bbc3740c59d1?w=1200',
      photo: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400',
    },
  ];

  for (const e of eventDefs) {
    const slug = `${e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
    const exists = await prisma.event.findUnique({ where: { slug } });
    if (exists) continue;
    await prisma.event.create({
      data: {
        name: e.name,
        slug,
        category: e.category,
        status: 'PUBLISHED',
        featured: e.featured ?? false,
        startsAt: e.startsAt,
        doorsOpenAt: new Date(e.startsAt.getTime() - 60 * 60 * 1000),
        description: `Experience ${e.name} at F Bar by FTV, Koregaon Park. ${e.bio}`,
        flyerUrl: e.flyer,
        performerName: e.performer,
        performerBio: e.bio,
        performerPhoto: e.photo,
        performerSocial: { instagram: 'https://instagram.com' },
        dressCode: e.dress,
        ageRestriction: 21,
        ladiesFreeBefore: e.category === 'LADIES_NIGHT' ? new Date(e.startsAt.getTime()) : null,
        tiers: {
          create: [
            { name: 'Early Bird', type: 'EARLY_BIRD', price: 400, quantity: 50, sold: 38, inclusions: ['1 drink'], isEarlyBird: true, sortOrder: 0 },
            { name: 'General Entry', type: 'GENERAL', price: 500, quantity: 200, sold: 60, inclusions: ['1 drink'], drinksCount: 1, sortOrder: 1 },
            { name: 'Couple Entry', type: 'COUPLE', price: 800, quantity: 80, sold: 20, inclusions: ['2 drinks'], drinksCount: 2, sortOrder: 2 },
            { name: 'Stag Entry', type: 'STAG', price: 600, quantity: 100, sold: 10, inclusions: [], sortOrder: 3 },
            { name: 'VIP Table', type: 'VIP_TABLE', price: 1000, quantity: 6, sold: 1, inclusions: ['Bottle service'], minSpend: 5000, tableZone: 'STAGE_VIEW', sortOrder: 4 },
          ],
        },
      },
    });
  }

  // ---- Promo codes ----
  await prisma.promoCode.upsert({
    where: { code: 'FTV10' },
    create: { code: 'FTV10', description: '10% off entry', percentOff: 10, maxUses: 1000 },
    update: {},
  });
  await prisma.promoCode.upsert({
    where: { code: 'WELCOME100' },
    create: { code: 'WELCOME100', description: '₹100 off first booking', amountOff: 100, minOrder: 500 },
    update: {},
  });

  console.log('✅ Seed complete.');
  console.log('   Admin login phone: +919000000001 (OTP: 000000 in dev)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
