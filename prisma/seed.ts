/**
 * Seeds: 1 test user + ~20 destinations + ~5 predefined plan templates.
 * Run with: npx prisma db seed
 *
 * Idempotent: re-running is safe.
 *  - User: upserted by unique email.
 *  - Destination / PredefinedPlan: bulk-inserted only when the table is empty.
 */
import { PrismaClient } from '@prisma/client';
import {
  SEEDED_TEST_USER_EMAIL,
  SEEDED_TEST_USER_NAME,
} from '../src/users/users.constants';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------
async function seedUser() {
  const user = await prisma.user.upsert({
    where: { email: SEEDED_TEST_USER_EMAIL },
    update: { name: SEEDED_TEST_USER_NAME },
    create: { email: SEEDED_TEST_USER_EMAIL, name: SEEDED_TEST_USER_NAME },
  });
  console.log(`  user: upserted ${user.email} (${user.id})`);
}

// ---------------------------------------------------------------------------
// Destinations
// ---------------------------------------------------------------------------
const DESTINATIONS = [
  // Colombo
  { name: 'Galle Face Green', city: 'Colombo', category: 'landmark',
    lat: 6.9270, lng: 79.8447, recommendedDurationMinutes: 60,
    description: 'Seafront urban park popular for sunset strolls.' },
  { name: 'Gangaramaya Temple', city: 'Colombo', category: 'heritage',
    lat: 6.9166, lng: 79.8568, recommendedDurationMinutes: 90,
    description: 'Eclectic Buddhist temple complex with a small museum.' },
  { name: 'National Museum of Colombo', city: 'Colombo', category: 'museum',
    lat: 6.9105, lng: 79.8612, recommendedDurationMinutes: 120,
    description: "Sri Lanka's largest museum, covering 2,500 years of history." },
  { name: 'Pettah Market', city: 'Colombo', category: 'shopping',
    lat: 6.9389, lng: 79.8511, recommendedDurationMinutes: 90,
    description: 'Bustling street bazaar in the old commercial district.' },

  // Kandy
  { name: 'Temple of the Tooth', city: 'Kandy', category: 'heritage',
    lat: 7.2937, lng: 80.6413, recommendedDurationMinutes: 120,
    description: 'Sacred Buddhist temple housing a relic tooth of the Buddha.' },
  { name: 'Royal Botanical Gardens, Peradeniya', city: 'Kandy', category: 'nature',
    lat: 7.2710, lng: 80.5963, recommendedDurationMinutes: 180,
    description: '147-acre garden famed for its orchid collection.' },
  { name: 'Kandy Lake', city: 'Kandy', category: 'landmark',
    lat: 7.2906, lng: 80.6420, recommendedDurationMinutes: 60,
    description: "Artificial lake at the city's heart, ideal for a slow walk." },
  { name: 'Bahirawakanda Vihara Buddha', city: 'Kandy', category: 'heritage',
    lat: 7.2978, lng: 80.6262, recommendedDurationMinutes: 90,
    description: 'Hilltop statue offering panoramic views of Kandy.' },

  // Galle
  { name: 'Galle Fort', city: 'Galle', category: 'heritage',
    lat: 6.0257, lng: 80.2168, recommendedDurationMinutes: 180,
    description: 'UNESCO-listed Dutch-era fort with cobbled streets and ramparts.' },
  { name: 'Jungle Beach', city: 'Galle', category: 'beach',
    lat: 6.0073, lng: 80.2400, recommendedDurationMinutes: 120,
    description: 'Secluded crescent cove reached via a short jungle trail.' },
  { name: 'Japanese Peace Pagoda', city: 'Galle', category: 'heritage',
    lat: 6.0117, lng: 80.2294, recommendedDurationMinutes: 60,
    description: 'White stupa on Rumassala hill with sweeping bay views.' },
  { name: 'Unawatuna Beach', city: 'Galle', category: 'beach',
    lat: 6.0107, lng: 80.2486, recommendedDurationMinutes: 180,
    description: 'Crescent of golden sand with calm waters good for swimming.' },

  // Ella
  { name: 'Nine Arch Bridge', city: 'Ella', category: 'landmark',
    lat: 6.8765, lng: 81.0617, recommendedDurationMinutes: 90,
    description: 'Iconic colonial-era stone railway viaduct in tea country.' },
  { name: "Little Adam's Peak", city: 'Ella', category: 'nature',
    lat: 6.8693, lng: 81.0596, recommendedDurationMinutes: 180,
    description: 'Easy hike with sunrise vistas over Ella Gap.' },
  { name: 'Ravana Falls', city: 'Ella', category: 'nature',
    lat: 6.8487, lng: 81.0501, recommendedDurationMinutes: 60,
    description: '25-metre waterfall named after the Ramayana antagonist.' },
  { name: 'Ella Rock', city: 'Ella', category: 'nature',
    lat: 6.8552, lng: 81.0429, recommendedDurationMinutes: 240,
    description: 'Moderate-to-hard half-day hike, best at sunrise.' },

  // Sigiriya / Dambulla
  { name: 'Sigiriya Rock Fortress', city: 'Sigiriya', category: 'heritage',
    lat: 7.9569, lng: 80.7603, recommendedDurationMinutes: 240,
    description: 'Ancient rock-top palace, a UNESCO World Heritage Site.' },
  { name: 'Pidurangala Rock', city: 'Sigiriya', category: 'nature',
    lat: 7.9650, lng: 80.7547, recommendedDurationMinutes: 180,
    description: "Sister rock with the best view of Sigiriya itself." },
  { name: 'Dambulla Cave Temple', city: 'Sigiriya', category: 'heritage',
    lat: 7.8569, lng: 80.6492, recommendedDurationMinutes: 120,
    description: 'Cave complex of five sanctuaries with 153 Buddha statues.' },
  { name: 'Minneriya National Park', city: 'Sigiriya', category: 'wildlife',
    lat: 8.0344, lng: 80.8978, recommendedDurationMinutes: 240,
    description: 'Famous for "The Gathering" — hundreds of wild elephants.' },
];

async function seedDestinations() {
  const existing = await prisma.destination.count();
  if (existing > 0) {
    console.log(`  destinations: ${existing} already present, skipping`);
    return;
  }
  const result = await prisma.destination.createMany({ data: DESTINATIONS });
  console.log(`  destinations: inserted ${result.count}`);
}

// ---------------------------------------------------------------------------
// Predefined plan templates
// ---------------------------------------------------------------------------

// A day in a template, expressed in human terms. `destinations` is a list of
// destination names + spent times — names get resolved to ids at insert time.
interface DayTemplateInput {
  dayIndex: number;
  destinations: { destinationName: string; spentMinutes: number; order: number }[];
}

interface ClusterTemplateInput {
  sequenceOrder: number;
  residentLocationName: string;
  residentLocationCity: string;
  residentLocationLat: number;
  residentLocationLng: number;
  numDays: number;
  dayTemplates: DayTemplateInput[];
}

interface PlanTemplateInput {
  title: string;
  description: string;
  totalDays: number;
  baseHotelCity: string;
  tags: string[];
  imageUrls: string[]; // 3–6 hero/gallery photos per template; max 10
  clusters: ClusterTemplateInput[];
}

const PLAN_TEMPLATES: PlanTemplateInput[] = [
  {
    title: 'Colombo City Break — 3 days',
    description: 'A short city break sampling the food, history, and seafront of the capital.',
    totalDays: 3,
    baseHotelCity: 'Colombo',
    tags: ['city', 'short'],
    imageUrls: [
      'https://images.unsplash.com/photo-1742277295420-650b9134086a?w=1200&q=70', // Colombo Lotus Tower
      'https://images.unsplash.com/photo-1743613068015-70e0b51a40c0?w=1200&q=70', // City clock tower / traffic
      'https://images.unsplash.com/photo-1744156927170-35b4f0d95a1f?w=1200&q=70', // Sunset over sea (Galle Face Green vibe)
      'https://images.unsplash.com/photo-1665849050430-5e8c16bacf7e?w=1200&q=70', // Temple (Gangaramaya stand-in)
    ],
    clusters: [
      {
        sequenceOrder: 1,
        residentLocationName: 'Colombo City Hotel',
        residentLocationCity: 'Colombo',
        residentLocationLat: 6.9271,
        residentLocationLng: 79.8612,
        numDays: 3,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Galle Face Green', spentMinutes: 60, order: 1 },
            { destinationName: 'National Museum of Colombo', spentMinutes: 120, order: 2 },
            { destinationName: 'Pettah Market', spentMinutes: 90, order: 3 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Gangaramaya Temple', spentMinutes: 90, order: 1 },
            { destinationName: 'Pettah Market', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 3, destinations: [
            { destinationName: 'Galle Face Green', spentMinutes: 60, order: 1 },
          ] },
        ],
      },
    ],
  },
  {
    title: 'Kandy Cultural — 5 days',
    description: 'One night in Colombo, then deep into Kandyan heritage and gardens.',
    totalDays: 5,
    baseHotelCity: 'Kandy',
    tags: ['heritage', 'culture'],
    imageUrls: [
      'https://images.unsplash.com/photo-1665849050430-5e8c16bacf7e?w=1200&q=70', // Temple of the Tooth
      'https://images.unsplash.com/photo-1665849049123-2166b90b7b4c?w=1200&q=70', // People at Temple of the Tooth
      'https://images.unsplash.com/photo-1726403364732-6068dd9a1fba?w=1200&q=70', // Hill temple landscape
      'https://images.unsplash.com/photo-1585171328560-947fbd92d6f0?w=1200&q=70', // Tea green hill country
      'https://images.unsplash.com/photo-1566296314736-6eaac1ca0cb9?w=1200&q=70', // Train surrounded by trees
    ],
    clusters: [
      {
        sequenceOrder: 1,
        residentLocationName: 'Colombo Transit Hotel',
        residentLocationCity: 'Colombo',
        residentLocationLat: 6.9271,
        residentLocationLng: 79.8612,
        numDays: 1,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Galle Face Green', spentMinutes: 60, order: 1 },
            { destinationName: 'Gangaramaya Temple', spentMinutes: 90, order: 2 },
          ] },
        ],
      },
      {
        sequenceOrder: 2,
        residentLocationName: 'Kandy Heritage Inn',
        residentLocationCity: 'Kandy',
        residentLocationLat: 7.2906,
        residentLocationLng: 80.6337,
        numDays: 4,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Temple of the Tooth', spentMinutes: 120, order: 1 },
            { destinationName: 'Kandy Lake', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Royal Botanical Gardens, Peradeniya', spentMinutes: 180, order: 1 },
          ] },
          { dayIndex: 3, destinations: [
            { destinationName: 'Bahirawakanda Vihara Buddha', spentMinutes: 90, order: 1 },
            { destinationName: 'Kandy Lake', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 4, destinations: [
            { destinationName: 'Temple of the Tooth', spentMinutes: 60, order: 1 },
          ] },
        ],
      },
    ],
  },
  {
    title: 'Beach & Fort — 4 days',
    description: 'Galle Fort by day, Unawatuna by sunset. A slow southern coast itinerary.',
    totalDays: 4,
    baseHotelCity: 'Galle',
    tags: ['beach', 'heritage'],
    imageUrls: [
      'https://images.unsplash.com/photo-1744156927170-35b4f0d95a1f?w=1200&q=70', // Galle Fort sunset (crows on wall)
      'https://images.unsplash.com/photo-1645839451285-6010ab4a47d6?w=1200&q=70', // Unawatuna sandy beach
      'https://images.unsplash.com/photo-1649856092355-eee498b1d0f2?w=1200&q=70', // Unawatuna aerial view
      'https://images.unsplash.com/photo-1743613068015-70e0b51a40c0?w=1200&q=70', // Galle clock tower / streets
      'https://images.unsplash.com/photo-1726403364732-6068dd9a1fba?w=1200&q=70', // Coastal hill temple
    ],
    clusters: [
      {
        sequenceOrder: 1,
        residentLocationName: 'Galle Fort Stay',
        residentLocationCity: 'Galle',
        residentLocationLat: 6.0257,
        residentLocationLng: 80.2168,
        numDays: 4,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Galle Fort', spentMinutes: 180, order: 1 },
            { destinationName: 'Unawatuna Beach', spentMinutes: 120, order: 2 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Jungle Beach', spentMinutes: 120, order: 1 },
            { destinationName: 'Japanese Peace Pagoda', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 3, destinations: [
            { destinationName: 'Galle Fort', spentMinutes: 90, order: 1 },
            { destinationName: 'Unawatuna Beach', spentMinutes: 180, order: 2 },
          ] },
          { dayIndex: 4, destinations: [
            { destinationName: 'Galle Fort', spentMinutes: 60, order: 1 },
          ] },
        ],
      },
    ],
  },
  {
    title: 'Hill Country Adventure — 5 days',
    description: 'Kandy first, then Ella — temples, gardens, train rides, and Adam\'s Peak.',
    totalDays: 5,
    baseHotelCity: 'Ella',
    tags: ['nature', 'hiking'],
    imageUrls: [
      'https://images.unsplash.com/photo-1706766957895-65376015bbee?w=1200&q=70', // Nine Arch Bridge stone
      'https://images.unsplash.com/photo-1706766958001-176b3d7800ff?w=1200&q=70', // Train over Nine Arches in forest
      'https://images.unsplash.com/photo-1566766189268-ecac9118f2b7?w=1200&q=70', // Blue train at Nine Arch
      'https://images.unsplash.com/photo-1566296314736-6eaac1ca0cb9?w=1200&q=70', // Blue train surrounded by trees
      'https://images.unsplash.com/photo-1585171328560-947fbd92d6f0?w=1200&q=70', // Tea green hills
      'https://images.unsplash.com/photo-1544015759-237f87d55ef3?w=1200&q=70',    // Tea plantation aerial
    ],
    clusters: [
      {
        sequenceOrder: 1,
        residentLocationName: 'Kandy Hillside Inn',
        residentLocationCity: 'Kandy',
        residentLocationLat: 7.2906,
        residentLocationLng: 80.6337,
        numDays: 2,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Temple of the Tooth', spentMinutes: 120, order: 1 },
            { destinationName: 'Kandy Lake', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Royal Botanical Gardens, Peradeniya', spentMinutes: 180, order: 1 },
          ] },
        ],
      },
      {
        sequenceOrder: 2,
        residentLocationName: 'Ella Mountain Cabins',
        residentLocationCity: 'Ella',
        residentLocationLat: 6.8675,
        residentLocationLng: 81.0466,
        numDays: 3,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Nine Arch Bridge', spentMinutes: 90, order: 1 },
            { destinationName: 'Ravana Falls', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: "Little Adam's Peak", spentMinutes: 180, order: 1 },
          ] },
          { dayIndex: 3, destinations: [
            { destinationName: 'Ella Rock', spentMinutes: 240, order: 1 },
          ] },
        ],
      },
    ],
  },
  {
    title: 'Sri Lanka Highlights — 7 days',
    description: 'The full loop: Sigiriya, Kandy, Galle. Heritage, hills, and coast in one week.',
    totalDays: 7,
    baseHotelCity: 'Sigiriya',
    tags: ['highlights', 'multi-city'],
    imageUrls: [
      'https://images.unsplash.com/photo-1751247026229-518bfec9b5e6?w=1200&q=70', // Sigiriya at sunset
      'https://images.unsplash.com/photo-1704797390901-e1d20bd46647?w=1200&q=70', // Sigiriya rock + forest
      'https://images.unsplash.com/photo-1665849050430-5e8c16bacf7e?w=1200&q=70', // Temple of the Tooth, Kandy
      'https://images.unsplash.com/photo-1744156927170-35b4f0d95a1f?w=1200&q=70', // Galle Fort sunset
      'https://images.unsplash.com/photo-1706766957895-65376015bbee?w=1200&q=70', // Nine Arch Bridge
      'https://images.unsplash.com/photo-1742277295420-650b9134086a?w=1200&q=70', // Colombo Lotus Tower
    ],
    clusters: [
      {
        sequenceOrder: 1,
        residentLocationName: 'Sigiriya Jungle Lodge',
        residentLocationCity: 'Sigiriya',
        residentLocationLat: 7.9569,
        residentLocationLng: 80.7603,
        numDays: 2,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Sigiriya Rock Fortress', spentMinutes: 240, order: 1 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Pidurangala Rock', spentMinutes: 180, order: 1 },
            { destinationName: 'Dambulla Cave Temple', spentMinutes: 120, order: 2 },
          ] },
        ],
      },
      {
        sequenceOrder: 2,
        residentLocationName: 'Kandy Lake View',
        residentLocationCity: 'Kandy',
        residentLocationLat: 7.2906,
        residentLocationLng: 80.6420,
        numDays: 2,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Temple of the Tooth', spentMinutes: 120, order: 1 },
            { destinationName: 'Kandy Lake', spentMinutes: 60, order: 2 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Royal Botanical Gardens, Peradeniya', spentMinutes: 180, order: 1 },
          ] },
        ],
      },
      {
        sequenceOrder: 3,
        residentLocationName: 'Galle Fort Stay',
        residentLocationCity: 'Galle',
        residentLocationLat: 6.0257,
        residentLocationLng: 80.2168,
        numDays: 3,
        dayTemplates: [
          { dayIndex: 1, destinations: [
            { destinationName: 'Galle Fort', spentMinutes: 180, order: 1 },
          ] },
          { dayIndex: 2, destinations: [
            { destinationName: 'Unawatuna Beach', spentMinutes: 180, order: 1 },
          ] },
          { dayIndex: 3, destinations: [
            { destinationName: 'Jungle Beach', spentMinutes: 120, order: 1 },
          ] },
        ],
      },
    ],
  },
];

async function seedPredefinedPlans() {
  const existing = await prisma.predefinedPlan.count();
  if (existing > 0) {
    console.log(`  predefined plans: ${existing} already present, skipping`);
    return;
  }

  // Look up destination ids by name once
  const destinations = await prisma.destination.findMany({ select: { id: true, name: true } });
  const idByName = new Map(destinations.map((d) => [d.name, d.id]));

  let planCount = 0;
  let clusterCount = 0;
  let dayCount = 0;

  for (const template of PLAN_TEMPLATES) {
    await prisma.predefinedPlan.create({
      data: {
        title: template.title,
        description: template.description,
        totalDays: template.totalDays,
        baseHotelCity: template.baseHotelCity,
        tags: template.tags,
        imageUrls: template.imageUrls,
        clusters: {
          create: template.clusters.map((cluster) => ({
            sequenceOrder: cluster.sequenceOrder,
            residentLocationName: cluster.residentLocationName,
            residentLocationCity: cluster.residentLocationCity,
            residentLocationLat: cluster.residentLocationLat,
            residentLocationLng: cluster.residentLocationLng,
            numDays: cluster.numDays,
            dayTemplates: {
              create: cluster.dayTemplates.map((day) => ({
                dayIndex: day.dayIndex,
                destinations: day.destinations.map((d) => {
                  const id = idByName.get(d.destinationName);
                  if (!id) {
                    throw new Error(
                      `Seed: destination "${d.destinationName}" not in catalog (template "${template.title}")`,
                    );
                  }
                  return { destinationId: id, spentMinutes: d.spentMinutes, order: d.order };
                }),
              })),
            },
          })),
        },
      },
    });
    planCount += 1;
    clusterCount += template.clusters.length;
    dayCount += template.clusters.reduce((sum, c) => sum + c.dayTemplates.length, 0);
  }

  console.log(
    `  predefined plans: inserted ${planCount} plans, ${clusterCount} cluster templates, ${dayCount} day templates`,
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('Seeding...');
  await seedUser();
  await seedDestinations();
  await seedPredefinedPlans();
  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
