import type { MenuTemplate } from './template.types';

/**
 * Harmony Dining & Event Center menu, transcribed from the supplied
 * `menu.docx`. The document contains NO prices and NO dietary labels, so every
 * item imports as DRAFT / PENDING_REVIEW with no price and no dietary
 * classification. Nothing here is invented: `source` lists the exact document
 * lines each entry came from (in document order) so the import can be verified
 * line-by-line against the Word file.
 */

const VG = (key: string, name: string, values: string[]) => ({
  key,
  name,
  values,
});

export const harmonyDiningTemplate: MenuTemplate = {
  key: 'harmony-dining',
  version: 1,
  name: 'Harmony Dining & Event Center — full menu',
  description:
    'All 14 categories, items and variants from the supplied menu document. Prices and dietary labels are left for review.',
  tenantSpecific: true,

  variantGroups: [
    VG('filling', 'Filling', ['Vegetable', 'Chicken']),
    VG('momo_style', 'Momo style', ['Steam', 'Jhol', 'Chilli', 'Kothey', 'Fried']),
    VG('noodle_rice_choice', 'Choice', ['Vegetable', 'Chicken', 'Mixed']),
    VG('soup_type', 'Soup type', ['Veg', 'Non-veg']),
    VG('tom_yum_type', 'Tom yum type', ['Pak', 'Kai', 'Kung']),
    VG('bandel_style', 'Bandel style', ['Boiled', 'Tareko', 'Sadeko']),
    VG('thali_type', 'Thali type', ['Vegetable', 'Chicken', 'Mutton', 'Fish']),
    VG('pasta_sauce', 'Pasta sauce', [
      'Pomodoro',
      'Arrabbiata',
      'Alfredo',
      'Carbonara',
      'Bolognese',
    ]),
    VG('protein', 'Protein', ['Veg', 'Tofu', 'Chicken', 'Fish', 'Prawn']),
    VG('portion', 'Portion', ['Half', 'Full']),
    VG('murge_style', 'Murge style', ['Curry', 'Tikka masala', 'Butter masala']),
    VG('mutton_style', 'Mutton style', ['Curry', 'Masala', 'Rogan josh']),
    VG('pulau_type', 'Pulau type', ['Peas', 'Masala']),
    VG('dal_style', 'Dal style', ['Plain', 'Fried', 'Tadka', 'Makhani']),
    VG('naan_type', 'Naan type', ['Plain', 'Butter', 'Garlic', 'Cheese']),
  ],

  // Spelling fixes applied to display names. Source lines stay verbatim.
  corrections: [
    { from: 'Prown thoke salad', to: 'Prawn thoke salad' },
    { from: 'Ceaser salad', to: 'Caesar salad' },
    { from: 'White chicken lalipop', to: 'White chicken lollipop' },
    { from: 'Paneer salt & papper', to: 'Paneer salt & pepper' },
    { from: 'Trout fish nepaly style', to: 'Trout fish Nepali style' },
    { from: 'Panne pasta', to: 'Penne pasta' },
    { from: 'arrabita', to: 'Arrabbiata' },
    { from: 'Manchurain sauce', to: 'Manchurian sauce' },
    { from: 'Matter paneer', to: 'Matar paneer' },
    { from: 'Ice -Cream Sunde', to: 'Ice cream sundae' },
  ],

  // Entries the document leaves ambiguous; kept as written and flagged.
  reviewNotes: [
    '"Chilli(C)" in the momo table: the "(C)" is kept out of the name; confirm what it means.',
    '"Sizzling brown" looks truncated (brownie?); kept as written.',
    '"Chapati \\ tandoori roti" was split into two items.',
    '"Nepali thali" lists Vegetable / Chicken / Mutton / Fish; modelled as one item with a Thali type variant.',
    'Dietary labels (Veg / Non-veg / Egg) are not in the document and were not assigned.',
  ],

  categories: [
    {
      key: 'appetizers',
      name: 'Appetizers',
      groupKey: 'FOOD',
      heading: 'APPETIZERS',
      subcategories: [
        {
          key: 'salads',
          name: 'Salads',
          suggested: true,
          items: [
            { key: 'chicken-avocado-salad', name: 'Chicken avocado salad', source: ['Chicken avocado salad'] },
            { key: 'prawn-thoke-salad', name: 'Prawn thoke salad', source: ['Prown thoke salad'] },
            { key: 'caesar-salad', name: 'Caesar salad', source: ['Ceaser salad'] },
            { key: 'fresh-garden-salad', name: 'Fresh garden salad', source: ['Fresh garden salad'] },
            { key: 'greek-salad', name: 'Greek salad', source: ['Greek salad'] },
          ],
        },
      ],
    },
    {
      key: 'soup',
      name: 'Soup',
      groupKey: 'FOOD',
      heading: 'Soup',
      items: [
        { key: 'creamy-mushroom-bisque', name: 'Creamy mushroom bisque', source: ['Creamy mushroom bisque'] },
        { key: 'mixed-vegetable-soup', name: 'Mixed vegetable soup', source: ['Mixed vegetable soup'] },
        { key: 'hot-and-sour-soup', name: 'Hot & sour soup', source: ['Hot & sour soup', '(veg & nonveg)'], variantGroups: [{ group: 'soup_type' }] },
        { key: 'nepalese-qwati-soup', name: 'Nepalese qwati soup', source: ['Nepalese qwati soup'] },
        { key: 'tom-yum-soup', name: 'Tom yum soup', source: ['Tom yum soup', '(pak, kai, kung)'], variantGroups: [{ group: 'tom_yum_type' }] },
      ],
    },
    {
      key: 'snacks',
      name: 'Snacks',
      groupKey: 'FOOD',
      heading: 'Snacks',
      subcategories: [
        {
          key: 'snacks-vegetarian',
          name: 'Vegetarian',
          heading: 'Vegetable:',
          items: [
            { key: 'rock-and-corn', name: 'Rock & corn', source: ['Rock & corn'] },
            { key: 'corn-and-cheese-balls', name: 'Corn & cheese balls', source: ['Corn &cheese balls'] },
            { key: 'american-crispy-corn', name: 'American crispy corn', source: ['American crispy corn'] },
            { key: 'stuffed-papadum', name: 'Stuffed papadum', source: ['Stuffed papadum'] },
            { key: 'stuffed-mushroom', name: 'Stuffed mushroom', source: ['Stuffed mushroom'] },
            { key: 'timbur-tofu', name: 'Timbur tofu', source: ['Timbur tofu'] },
            { key: 'honey-chilli-potato', name: 'Honey chilli potato', source: ['Honey chilli potato'] },
            { key: 'crispy-parale-mushroom', name: 'Crispy parale mushroom', source: ['Crispy parale mushroom'] },
            { key: 'paneer-salt-and-pepper', name: 'Paneer salt & pepper', source: ['Paneer salt & papper'] },
            { key: 'cheese-stick', name: 'Cheese stick', source: ['Cheese stick'] },
          ],
        },
        {
          key: 'snacks-non-vegetarian',
          name: 'Non-Vegetarian',
          heading: 'Nonvegetable:',
          items: [
            { key: 'white-chicken-lollipop', name: 'White chicken lollipop', source: ['White chicken lalipop'] },
            { key: 'white-chicken-tender', name: 'White chicken tender', source: ['White chicken tender'] },
            { key: 'orange-chicken', name: 'Orange chicken', source: ['Orange chicken'] },
            { key: 'chicken-nuggets', name: 'Chicken nuggets', source: ['Chicken nuggets'] },
            { key: 'chicken-chilli', name: 'Chicken chilli', source: ['Chicken chilli'] },
            { key: 'buffalo-chicken-wings', name: 'Buffalo chicken wings', source: ['Buffalo chicken wings'] },
            { key: 'spicy-soya-chicken-wings', name: 'Spicy soya chicken wings', source: ['Spicy soya chicken wings'] },
            { key: 'chicken-and-cheese-balls', name: 'Chicken & cheese balls', source: ['Chicken &cheese balls'] },
            { key: 'fish-finger', name: 'Fish finger', source: ['Fish finger'] },
            { key: 'tawa-fish', name: 'Tawa fish', source: ['Tawa fish'] },
            { key: 'butter-garlic-prawn', name: 'Butter garlic prawn', source: ['Butter garlic prawn'] },
            { key: 'volcano-prawn', name: 'Volcano prawn', source: ['Volcano prawn'] },
            { key: 'cajun-spicy-fish', name: 'Cajun spicy fish', source: ['Cajun spicy fish'] },
          ],
        },
      ],
    },
    {
      key: 'typical-nepalese-cuisine',
      name: 'Typical Nepalese Cuisine',
      groupKey: 'FOOD',
      heading: 'Typical Nepalese cuisine',
      items: [
        { key: 'maas-ko-bara', name: 'Maas ko bara', source: ['Maas ko bara'] },
        { key: 'badam-sadeko', name: 'Badam sadeko', source: ['Badam sadeko'] },
        { key: 'bhatmash-sadeko', name: 'Bhatmash sadeko', source: ['Bhatmash sadeko'] },
        { key: 'mustang-piro-aaloo', name: 'Mustang piro aaloo', source: ['Mustang piro aaloo'] },
        { key: 'hariyo-kerau-ra-makai-sandeko', name: 'Hariyo kerau ra makai sandeko', source: ['Hariyo kerau ra makai sandeko'] },
        { key: 'aaloo-tareko', name: 'Aaloo tareko', source: ['Aaloo tareko'] },
        { key: 'naram-chara-ko-choila-sadeko', name: 'Naram chara ko choila, sadeko', source: ['Naram chara ko choila, sadeko'] },
        { key: 'tama-chicken', name: 'Tama chicken', source: ['Tama chicken'] },
        { key: 'timbur-chicken', name: 'Timbur chicken', source: ['Timbur chicken'] },
        { key: 'chicken-dameko', name: 'Chicken dameko', source: ['Chicken dameko'] },
        { key: 'chicken-sekuwa', name: 'Chicken sekuwa', source: ['Chicken sekuwa'] },
        { key: 'piro-chicken-pangra', name: 'Piro chicken pangra', source: ['Piro chicken pangra'] },
        { key: 'mutton-bhutan', name: 'Mutton Bhutan', source: ['Mutton Bhutan'] },
        { key: 'mutton-sukuti', name: 'Mutton sukuti', source: ['Mutton sukuti'] },
        { key: 'mutton-sekuwa', name: 'Mutton sekuwa', source: ['Mutton sekuwa'] },
        { key: 'mutton-gurkha-style', name: 'Mutton Gurkha style', source: ['Mutton Gurkha style'] },
        { key: 'bandel', name: 'Bandel', source: ['Bandel (boiled,tareko,sadeko)'], variantGroups: [{ group: 'bandel_style' }] },
        { key: 'trout-fish-nepali-style', name: 'Trout fish Nepali style', source: ['Trout fish nepaly style'] },
      ],
    },
    {
      key: 'must-eat-in-nepal',
      name: 'Must Eat in Nepal',
      groupKey: 'FOOD',
      heading: 'Must eat in Nepal',
      subcategories: [
        {
          key: 'momo',
          name: 'Momo',
          suggested: true,
          items: [
            {
              key: 'momo',
              name: 'Momo',
              source: ['Mo: Mo', 'Steam', 'Jhol', 'Chilli(C)', 'Kothey', 'Fried', 'Vegetable', 'Chicken'],
              variantGroups: [{ group: 'filling' }, { group: 'momo_style' }],
            },
          ],
        },
        {
          key: 'chowmein',
          name: 'Chowmein',
          suggested: true,
          items: [
            { key: 'chowmein', name: 'Chowmein', source: ['Chowmein (veg\\chi\\ mixed)'], variantGroups: [{ group: 'noodle_rice_choice' }] },
          ],
        },
        {
          key: 'fried-rice',
          name: 'Fried Rice',
          suggested: true,
          items: [
            { key: 'fried-rice', name: 'Fried rice', source: ['Fried rice (veg\\chi\\ mixed)'], variantGroups: [{ group: 'noodle_rice_choice' }] },
          ],
        },
      ],
    },
    {
      key: 'nepali-thali',
      name: 'Nepali Thali (Dal Bhat)',
      groupKey: 'FOOD',
      heading: 'Nepali thali(dal -bhat)',
      items: [
        {
          key: 'nepali-thali',
          name: 'Nepali Thali (Dal Bhat)',
          source: ['Vegetable', 'Chicken', 'Mutton', 'Fish'],
          variantGroups: [{ group: 'thali_type' }],
        },
      ],
    },
    {
      key: 'round-the-clock',
      name: 'Round the Clock',
      groupKey: 'FOOD',
      heading: 'Round the clock',
      subcategories: [
        {
          key: 'sandwich',
          name: 'Sandwich',
          suggested: true,
          items: [
            { key: 'vegetable-sandwich', name: 'Vegetable sandwich', source: ['Vegetable sandwich'] },
            { key: 'cheese-sandwich', name: 'Cheese sandwich', source: ['Cheese sandwich'] },
            { key: 'chicken-sandwich', name: 'Chicken sandwich', source: ['Chicken sandwich'] },
            { key: 'club-sandwich', name: 'Club sandwich', source: ['Club sandwich'] },
          ],
        },
        {
          key: 'burger',
          name: 'Burger',
          suggested: true,
          items: [
            { key: 'vegetable-burger', name: 'Vegetable burger', source: ['Vegetable burger'] },
            { key: 'chicken-burger', name: 'Chicken burger', source: ['Chicken burger'] },
          ],
        },
        {
          key: 'katti-roll',
          name: 'Katti Roll',
          suggested: true,
          items: [
            { key: 'vegetable-katti-roll', name: 'Vegetable katti roll', source: ['Vegetable katti roll'] },
            { key: 'chicken-katti-roll', name: 'Chicken katti roll', source: ['Chicken katti roll'] },
          ],
        },
      ],
    },
    {
      key: 'our-main-courses',
      name: 'Our Main Courses',
      groupKey: 'FOOD',
      heading: 'Our main courses',
      subcategories: [
        {
          key: 'continental',
          name: 'Continental',
          suggested: true,
          items: [
            { key: 'thyme-garlic-chicken', name: 'Thyme garlic chicken', source: ['Thyme garlic chicken'] },
            { key: 'chicken-sizzler', name: 'Chicken sizzler', source: ['Chicken sizzler'] },
            { key: 'grilled-prawn', name: 'Grilled prawn', source: ['Grilled prawn'] },
            { key: 'skillet-fish', name: 'Skillet fish', source: ['Skillet fish'] },
            { key: 'fish-and-chips', name: 'Fish & chips', source: ['Fish &chips'] },
          ],
        },
        {
          key: 'pasta',
          name: 'Pasta',
          suggested: true,
          items: [
            {
              key: 'penne-pasta',
              name: 'Penne pasta',
              source: ['Panne pasta (pomodoro\\arrabita \\alfredo\\carbonara\\bolognese)'],
              variantGroups: [{ group: 'pasta_sauce' }],
            },
          ],
        },
        {
          key: 'asian-cuisine',
          name: 'Asian Cuisine',
          suggested: true,
          items: [
            { key: 'stir-fried', name: 'Stir fried', source: ['Stir fried (veg\\ tofu\\chicken\\fish\\prawn)'], variantGroups: [{ group: 'protein', values: ['Veg', 'Tofu', 'Chicken', 'Fish', 'Prawn'] }] },
            { key: 'szechwan-sauce', name: 'Szechwan sauce', source: ['Szechwan sauce (tofu\\chicken \\fish \\prawn)'], variantGroups: [{ group: 'protein', values: ['Tofu', 'Chicken', 'Fish', 'Prawn'] }] },
            { key: 'manchurian-sauce', name: 'Manchurian sauce', source: ['Manchurain sauce (veg\\chicken\\fish\\prawn)'], variantGroups: [{ group: 'protein', values: ['Veg', 'Chicken', 'Fish', 'Prawn'] }] },
            { key: 'hot-garlic-sauce', name: 'Hot garlic sauce', source: ['Hot garlic sauce (veg\\chicken\\fish\\prawn)'], variantGroups: [{ group: 'protein', values: ['Veg', 'Chicken', 'Fish', 'Prawn'] }] },
            { key: 'kung-pao', name: 'Kung pao', source: ['Kung pao (tofu\\chicken\\ prawn)'], variantGroups: [{ group: 'protein', values: ['Tofu', 'Chicken', 'Prawn'] }] },
          ],
        },
      ],
    },
    {
      key: 'maharaja-kitchen',
      name: 'From the Maharaja Kitchen',
      groupKey: 'FOOD',
      heading: 'From the maharaja kitchen',
      subcategories: [
        {
          key: 'biryani',
          name: 'Biryani',
          suggested: true,
          items: [
            { key: 'vegetable-biryani', name: 'Vegetable biryani', source: ['Vegetable biryani'] },
            { key: 'murge-biryani', name: 'Murge biryani', source: ['murge biryani'] },
            { key: 'mutton-biryani', name: 'Mutton biryani', source: ['Mutton biryani'] },
          ],
        },
        {
          key: 'tikka',
          name: 'Tikka',
          suggested: true,
          items: [
            { key: 'paneer-tikka', name: 'Paneer tikka', source: ['Paneer tikka'] },
            { key: 'fish-tikka', name: 'Fish tikka', source: ['Fish  tikka'] },
            { key: 'murge-tikka', name: 'Murge tikka', source: ['Murge tikka'] },
          ],
        },
        {
          key: 'tandoori',
          name: 'Tandoori',
          suggested: true,
          items: [
            { key: 'murge-tandoori', name: 'Murge tandoori', source: ['murge tandoori (half\\full)'], variantGroups: [{ group: 'portion' }] },
          ],
        },
      ],
    },
    {
      key: 'choices-of-curry',
      name: 'Choices of Curry',
      groupKey: 'FOOD',
      heading: 'Choices of curry',
      items: [
        { key: 'mixed-vegetable', name: 'Mixed vegetable', source: ['Mixed vegetable'] },
        { key: 'malai-kofta', name: 'Malai kofta', source: ['Malai kofta'] },
        { key: 'matar-paneer', name: 'Matar paneer', source: ['Matter paneer'] },
        { key: 'murge', name: 'Murge', source: ['Murge (curry \\tikka masala\\butter masala)'], variantGroups: [{ group: 'murge_style' }] },
        { key: 'gowa-fish-curry', name: 'Gowa fish curry', source: ['Gowa fish curry'] },
        { key: 'mutton', name: 'Mutton', source: ['Mutton (curry\\masala\\rogan josh)'], variantGroups: [{ group: 'mutton_style' }] },
      ],
    },
    {
      key: 'pasand-ki-chawal',
      name: 'Pasand Ki Chawal',
      groupKey: 'FOOD',
      heading: 'Pasand ki chawal',
      items: [
        { key: 'sada-chawal', name: 'Sada chawal', source: ['Sada chawal'] },
        { key: 'jeera-chawal', name: 'Jeera chawal', source: ['Jeera chawal'] },
        { key: 'pulau', name: 'Pulau', source: ['Pulau (peas\\masala\\)'], variantGroups: [{ group: 'pulau_type' }] },
      ],
    },
    {
      key: 'pasand-ki-dal',
      name: 'Pasand Ki Dal',
      groupKey: 'FOOD',
      heading: 'Pasand ki dal',
      items: [
        { key: 'dal', name: 'Dal', source: ['Plain\\fried\\tadka\\makhani'], variantGroups: [{ group: 'dal_style' }] },
      ],
    },
    {
      key: 'choices-of-side-dishes',
      name: 'Choices of Side Dishes',
      groupKey: 'FOOD',
      heading: 'Choices of side dishes',
      subcategories: [
        {
          key: 'roti',
          name: 'Roti',
          suggested: true,
          items: [
            { key: 'chapati', name: 'Chapati', source: ['Chapati \\tandoori roti'] },
            { key: 'tandoori-roti', name: 'Tandoori roti', source: ['Chapati \\tandoori roti'] },
          ],
        },
        {
          key: 'naan',
          name: 'Naan',
          suggested: true,
          items: [
            { key: 'naan', name: 'Naan', source: ['Naan (plain\\butter\\ garlic \\cheese)'], variantGroups: [{ group: 'naan_type' }] },
          ],
        },
      ],
    },
    {
      key: 'desserts',
      name: 'Desserts',
      groupKey: 'FOOD',
      heading: 'Desserts',
      items: [
        { key: 'yogurt-sikharni', name: 'Yogurt sikharni', source: ['Yogurt sikharni'] },
        { key: 'bhapa-doi', name: 'Bhapa Doi', source: ['Bhapa Doi'] },
        { key: 'hari-mirch-ki-haluwa', name: 'Hari mirch ki haluwa', source: ['Hari mirch ki haluwa'] },
        { key: 'gulab-jamun', name: 'Gulab jamun', source: ['Gulab jamun'] },
        { key: 'sizzling-brown', name: 'Sizzling brown', source: ['Sizzling brown'] },
        { key: 'ice-cream-sundae', name: 'Ice cream sundae', source: ['Ice -Cream Sunde'] },
      ],
    },
  ],
};
