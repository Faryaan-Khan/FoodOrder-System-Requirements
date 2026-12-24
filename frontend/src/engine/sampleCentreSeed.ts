import type { Clock } from './clock';
import type { DietaryTag, MenuItem, MenuSection, OpeningPeriod, OptionGroup, Weekday } from './contract';
import { uuidv7 } from './ids';
import { newStallRecord, DEFAULT_SETTINGS } from './orderEngine';
import type { MenuRecord, SettingsRecord, StallRecord } from './records';
import type { Tx } from './storage';

/**
 * The sample hawker centre a visitor can load on the first-run screen, so the
 * catalogue has stalls and dishes to try. Prices are sample data in sen.
 * Sample accounts come from sample.ts and are written only when the visitor
 * asks; their passwords are in the code by design and shown on the sign-in
 * screen, and they are hashed like any other password (NFR04 fit 5).
 */

type DishSpec = {
  name: string;
  description: string;
  price: number;
  tags: DietaryTag[];
  options?: GroupSpec[];
  available?: boolean;
};
type GroupSpec = { name: string; min: number; max: number; choices: [string, number][] };
type StallSpec = {
  name: string;
  cuisine: string;
  /** Which shipped dish photo the stall shows (see components/dishArt.ts). */
  art: string;
  /**
   * How many days before the sample centre was loaded the stall joined it.
   * Stalls that joined in the last 30 days carry the Baru (new) tag.
   */
  joinedDaysAgo: number;
  deliveryFee: number;
  prepMinutes: number;
  hours: [string, string];
  closedOn?: Weekday[];
  sections: [string, DishSpec[]][];
};

const spice: GroupSpec = {
  name: 'Spice level',
  min: 1,
  max: 1,
  choices: [
    ['Not spicy', 0],
    ['Medium', 0],
    ['Very spicy', 0],
  ],
};
const egg: GroupSpec = {
  name: 'Add egg',
  min: 0,
  max: 1,
  choices: [
    ['Fried egg', 150],
    ['Boiled egg', 120],
  ],
};
const drinkTemp: GroupSpec = {
  name: 'Hot or iced',
  min: 1,
  max: 1,
  choices: [
    ['Hot', 0],
    ['Iced', 30],
  ],
};
const sweetness: GroupSpec = {
  name: 'Sweetness',
  min: 1,
  max: 1,
  choices: [
    ['Less sweet', 0],
    ['Normal', 0],
  ],
};

export const DEMO_STALLS: StallSpec[] = [
  {
    name: "Kak Nor's Nasi Lemak",
    art: 'nasi-lemak',
    joinedDaysAgo: 400,
    cuisine: 'Malay',
    deliveryFee: 300,
    prepMinutes: 8,
    hours: ['07:00', '15:00'],
    sections: [
      [
        'Rice',
        [
          {
            name: 'Nasi lemak ayam goreng',
            description: 'Coconut rice, sambal, anchovies, peanuts, cucumber and fried chicken.',
            price: 1250,
            tags: ['halal', 'spicy', 'contains_nuts', 'contains_seafood'],
            options: [
              spice,
              egg,
              {
                name: 'Add sides',
                min: 0,
                max: 3,
                choices: [
                  ['Beef rendang', 600],
                  ['Sambal squid', 500],
                  ['Extra sambal', 100],
                ],
              },
            ],
          },
          {
            name: 'Nasi lemak biasa',
            description: 'Coconut rice with sambal, anchovies, peanuts, cucumber and half an egg.',
            price: 450,
            tags: ['halal', 'spicy', 'contains_nuts', 'contains_seafood'],
            options: [spice],
          },
          {
            name: 'Nasi goreng kampung',
            description: 'Village fried rice with water spinach, chilli and fried anchovies.',
            price: 1000,
            tags: ['halal', 'spicy', 'contains_seafood'],
            options: [spice, egg],
          },
        ],
      ],
      [
        'Drinks',
        [
          {
            name: 'Teh tarik',
            description: 'Pulled milk tea.',
            price: 280,
            tags: ['halal', 'vegetarian'],
            options: [drinkTemp, sweetness],
          },
        ],
      ],
    ],
  },
  {
    name: 'Ah Seng Char Kway Teow',
    art: 'char-kway-teow',
    joinedDaysAgo: 400,
    cuisine: 'Chinese',
    deliveryFee: 300,
    prepMinutes: 10,
    hours: ['11:00', '21:00'],
    closedOn: ['mon'],
    sections: [
      [
        'Noodles',
        [
          {
            name: 'Char kway teow',
            description: 'Flat rice noodles fried hard with prawns, bean sprouts, chives and egg.',
            price: 1100,
            tags: ['contains_seafood', 'spicy'],
            options: [
              spice,
              {
                name: 'Size',
                min: 1,
                max: 1,
                choices: [
                  ['Regular', 0],
                  ['Large', 300],
                ],
              },
            ],
          },
          {
            name: 'Wantan mee',
            description: 'Egg noodles with char siu, greens and wantan dumplings.',
            price: 950,
            tags: [],
            options: [
              {
                name: 'Dry or soup',
                min: 1,
                max: 1,
                choices: [
                  ['Dry', 0],
                  ['Soup', 0],
                ],
              },
            ],
          },
          {
            name: 'Vegetarian fried bee hoon',
            description: 'Rice vermicelli with cabbage, carrot and mushroom.',
            price: 800,
            tags: ['vegetarian', 'vegan'],
          },
        ],
      ],
      [
        'Drinks',
        [
          {
            name: 'Kopi O',
            description: 'Black coffee with sugar.',
            price: 220,
            tags: ['vegan'],
            options: [drinkTemp, sweetness],
          },
        ],
      ],
    ],
  },
  {
    name: 'Mamak Ali',
    art: 'roti-canai',
    joinedDaysAgo: 400,
    cuisine: 'Mamak',
    deliveryFee: 250,
    prepMinutes: 6,
    hours: ['18:00', '03:00'],
    sections: [
      [
        'Roti',
        [
          {
            name: 'Roti canai',
            description: 'Flaky flatbread with dhal and curry.',
            price: 200,
            tags: ['halal', 'vegetarian'],
          },
          {
            name: 'Roti telur bawang',
            description: 'Roti folded around egg and onion.',
            price: 350,
            tags: ['halal', 'vegetarian'],
          },
          {
            name: 'Murtabak daging',
            description: 'Stuffed pan bread with spiced minced beef, egg and onion.',
            price: 1200,
            tags: ['halal'],
          },
        ],
      ],
      [
        'Noodles',
        [
          {
            name: 'Mee goreng mamak',
            description: 'Yellow noodles in a sweet and spicy tomato chilli sauce with tofu and potato.',
            price: 900,
            tags: ['halal', 'spicy'],
            options: [spice, egg],
          },
        ],
      ],
      [
        'Drinks',
        [
          {
            name: 'Teh tarik',
            description: 'Pulled milk tea.',
            price: 250,
            tags: ['halal', 'vegetarian'],
            options: [drinkTemp, sweetness],
          },
          {
            name: 'Milo dinosaur',
            description: 'Iced chocolate malt with Milo powder on top.',
            price: 600,
            tags: ['halal', 'vegetarian'],
          },
        ],
      ],
    ],
  },
  {
    name: 'Pak Mat Satay',
    art: 'satay',
    joinedDaysAgo: 400,
    cuisine: 'Malay',
    deliveryFee: 350,
    prepMinutes: 15,
    hours: ['17:00', '23:00'],
    sections: [
      [
        'Satay',
        [
          {
            name: 'Satay ayam, 10 sticks',
            description: 'Turmeric chicken over charcoal with peanut sauce, rice cake and cucumber.',
            price: 1500,
            tags: ['halal', 'contains_nuts'],
          },
          {
            name: 'Satay daging, 10 sticks',
            description: 'Beef skewers with peanut sauce, rice cake and onion.',
            price: 1800,
            tags: ['halal', 'contains_nuts'],
          },
          {
            name: 'Satay perut, 10 sticks',
            description: 'Beef tripe skewers.',
            price: 1600,
            tags: ['halal', 'contains_nuts'],
            available: false,
          },
        ],
      ],
    ],
  },
  {
    name: 'Penang Laksa Corner',
    art: 'laksa',
    joinedDaysAgo: 3,
    cuisine: 'Nyonya',
    deliveryFee: 300,
    prepMinutes: 9,
    hours: ['10:00', '20:00'],
    closedOn: ['tue'],
    sections: [
      [
        'Laksa',
        [
          {
            name: 'Asam laksa',
            description: 'Sour tamarind fish broth with thick rice noodles, mint, pineapple and prawn paste.',
            price: 1000,
            tags: ['contains_seafood', 'spicy'],
          },
          {
            name: 'Curry laksa',
            description: 'Coconut curry broth with noodles, tofu puffs and cockles.',
            price: 1200,
            tags: ['contains_seafood', 'spicy'],
            options: [spice],
          },
        ],
      ],
    ],
  },
  {
    name: 'Cendol Kak Yah',
    art: 'cendol',
    joinedDaysAgo: 3,
    cuisine: 'Dessert',
    deliveryFee: 200,
    prepMinutes: 4,
    hours: ['11:00', '22:00'],
    sections: [
      [
        'Desserts',
        [
          {
            name: 'Cendol',
            description: 'Shaved ice, pandan jelly, red beans, coconut milk and palm sugar.',
            price: 550,
            tags: ['halal', 'vegetarian'],
          },
          {
            name: 'Ais kacang',
            description: 'Shaved ice with sweet corn, jelly, red beans and rose syrup.',
            price: 600,
            tags: ['halal', 'vegetarian'],
          },
          {
            name: 'Sirap bandung',
            description: 'Rose syrup with evaporated milk over ice.',
            price: 300,
            tags: ['halal', 'vegetarian'],
          },
        ],
      ],
    ],
  },
];

const DAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a sample stall joined the centre, counted back from `nowMs`. */
function joinedAt(spec: StallSpec, nowMs: number): string {
  return new Date(nowMs - spec.joinedDaysAgo * DAY_MS).toISOString();
}

/**
 * Ratings that an earlier staging build typed into the sample stalls. They
 * came from no orders, so centres that loaded them get them taken off again.
 */
const TYPED_SAMPLE_RATINGS: Record<string, [number, number]> = {
  "Kak Nor's Nasi Lemak": [837, 182],
  'Ah Seng Char Kway Teow': [554, 126],
  'Mamak Ali': [391, 93],
  'Pak Mat Satay': [288, 64],
};

function build(spec: StallSpec, nowMs: number) {
  const id = () => uuidv7(nowMs);
  const stallId = id();
  const stall: StallRecord = {
    ...newStallRecord(
      stallId,
      { name: spec.name, cuisine: spec.cuisine, delivery_fee_sen: spec.deliveryFee },
      joinedAt(spec, nowMs),
    ),
    image_url: `sample:${spec.art}`,
    prep_minutes: spec.prepMinutes,
    opening_hours: DAYS.filter((d) => !spec.closedOn?.includes(d)).map((day): OpeningPeriod => ({
      day,
      open: spec.hours[0],
      close: spec.hours[1],
    })),
  };
  const sections: MenuSection[] = spec.sections.map(([name, dishes], sectionIndex) => {
    const sectionId = id();
    return {
      id: sectionId,
      stall_id: stallId,
      name,
      sort_order: sectionIndex,
      items: dishes.map((dish, index): MenuItem => ({
        id: id(),
        stall_id: stallId,
        section_id: sectionId,
        name: dish.name,
        description: dish.description,
        price_sen: dish.price,
        image_url: null,
        tags: dish.tags,
        available: dish.available ?? true,
        sort_order: index,
        option_groups: (dish.options ?? []).map((group): OptionGroup => ({
          id: id(),
          name: group.name,
          min_select: group.min,
          max_select: group.max,
          choices: group.choices.map(([choice, delta]) => ({ id: id(), name: choice, price_delta_sen: delta })),
        })),
      })),
    };
  });
  const now = new Date(nowMs).toISOString();
  const menu: MenuRecord = { stall_id: stallId, sections, archived: [], updated_at: now };
  return { stall, menu };
}

/** SampleCentreSeed (CR-05): builds the sample stalls and menus with fresh ids. */
export function buildSampleStalls(nowMs: number) {
  return DEMO_STALLS.map((spec) => ({ spec, ...build(spec, nowMs) }));
}

/**
 * Sample centres loaded by earlier builds get what later builds add, on the
 * next start: each sample stall's dish photo and join date, and the typed
 * ratings an earlier staging build added are taken off. Only stalls of the
 * loaded sample, matched by name, are touched. A stall keeps a picture of its
 * own, and keeps ratings that differ from the typed ones.
 */
export async function addSampleArt(tx: Tx, nowMs: number = Date.now()): Promise<void> {
  if (!(await tx.get('meta', 'sample_loaded'))) return;
  const specs = new Map(DEMO_STALLS.map((spec) => [spec.name, spec]));
  for (const stall of await tx.getAll<StallRecord>('stalls')) {
    const spec = specs.get(stall.name);
    if (!spec) continue;
    const typed = TYPED_SAMPLE_RATINGS[stall.name];
    const fixes: Partial<StallRecord> = {
      ...(stall.image_url === null ? { image_url: `sample:${spec.art}` } : {}),
      ...(stall.joined_at === undefined || stall.joined_at === null ? { joined_at: joinedAt(spec, nowMs) } : {}),
      ...(typed && stall.rating_total === typed[0] && stall.rating_count === typed[1]
        ? { rating_avg_x100: null, rating_count: 0, rating_total: 0 }
        : {}),
    };
    if (Object.keys(fixes).length > 0) await tx.put('stalls', { ...stall, ...fixes });
  }
}

/** Default platform settings, written with the sample centre or the first admin. */
export function defaultSettings(nowMs: number): SettingsRecord {
  return { key: 'platform', value: { ...DEFAULT_SETTINGS, updated_at: new Date(nowMs).toISOString() } };
}

export type { Clock };
