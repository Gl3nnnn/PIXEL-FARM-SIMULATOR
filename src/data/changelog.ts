export const GAME_VERSION = '3.12.0';

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '3.12.0',
    date: '2026-11-25',
    title: 'Hay Day style: a bright cartoon farm everywhere',
    changes: [
      'The whole farm now wears the cheerful mobile-farm look: vivid patchwork grass, puffy cloud trees, glossy cyan water, chunky fresh-tilled soil, white picket fences and bold outlined buildings.',
      'Every menu and panel became a warm wooden sign with a green header bar, cream cards and big juicy buttons — green to confirm, red to close — that squish down when you press them, just like a real cartoon button.',
      'Headings now use Fredoka, a rounded display font, so titles, coins and level numbers feel friendly and chunky everywhere, from the main menu to the fishing pond window.'
    ]
  },
  {
    version: '3.11.0',
    date: '2026-11-24',
    title: 'Realer water, a fishing pond you can watch',
    changes: [
      'Pond and lake water was repainted without the hard stripes: pale shallows melt into deep water, short wavelets drift sideways and fade, and tiny sun glints twinkle on the surface. The shore is now a soft wet edge with a broken foam line instead of a bright frame, ripples grow a second inner ring, and puddles and lily pads got the same soft treatment.',
      'Fishing now happens at a little pond you can see: sky and sun, glinting water, reeds at the edges, a bending rod, and your red-and-white bobber riding the line. Cast and watch — little nibbles dip the bobber before the real bite splashes and rings spread.',
      'The hooked fish fights like a fish: it darts in bursts, rests, flips and thrashes under the surface, blowing bubbles as it runs. A line-tension read-out tells you at a glance whether the line is slack, taut, or the fish just darted away.',
      'Landing a catch now shows a catch card with the fish picture, its name and what it sells for, plus a small splash of celebration. Every fish and rod icon was redrawn too — forked tails, gill lines, a proper reel and bobber.'
    ]
  },
  {
    version: '3.10.0',
    date: '2026-11-23',
    title: 'Libraries at work: a wealth chart, celebrations, cleaner type and a proper app install',
    changes: [
      'Stats gained a Wealth diary: a smooth line chart (powered by Chart.js) of your starting coins for the last 56 days, with hover readings and a plain summary of how far you have climbed. Every sleep adds a point.',
      'Big moments now burst into confetti (canvas-confetti): farmer level-ups get a triple pop and every achievement gets a sprinkle, in farm colours. The reduce-flashing setting and your system motion preference hush them.',
      'All menu text now renders in Inter, a clean modern typeface bundled with the game (Fontsource), so panels and numbers stay readable offline and on any device.',
      'Settings → Keepsakes can now install the farm as a real app when your browser offers it, and when a newer game version is waiting there, a Reload to update button swaps it in — no more surprise mid-game reloads, and your save is never touched.'
    ]
  },
  {
    version: '3.9.0',
    date: '2026-11-22',
    title: 'A calmer look: pale glass instead of black boxes',
    changes: [
      'The clock, coins, menu buttons and tool dock are now pale frosted glass with dark text, so they blend into the farm instead of sitting on it as heavy dark blocks.',
      'The bright neon edge on the grass is gone: colours are a little softer and the sunlit glow was turned down, so the farm reads like a calm painting rather than a glowing screen.',
      'Field name tags are now small cream cards with soft dark text, and the price sits neatly under the name.',
      'Panels still open over a light dimmed farm, so you never lose sight of where you are.'
    ]
  },
  {
    version: '3.8.0',
    date: '2026-11-21',
    title: 'A modern app around the farm: glass HUD, sheets, bigger tap targets',
    changes: [
      'The whole app shell was rebuilt in a clean 2027 style: frosted deep-green glass for the clock, coins and hotbar, warm cream panels with big soft corners, and one matching style for every button, card and popup.',
      'On phones, panels now slide up as bottom sheets that respect the notch and home-bar area, the hotbar and menus are easier to tap, and nothing spills off the edge of a small screen.',
      'Text is cleaner and steadier: numbers no longer jump around as they change, headings are calmer, and keyboard focus shows a clear ring. Reduced-motion settings now calm the menus down too.',
      'The loading screen, main menu and install colours match the new look, so the game feels like one polished app from the first tap.'
    ]
  },
  {
    version: '3.7.0',
    date: '2026-11-20',
    title: 'A modern look: sunlit fields, glass menus',
    changes: [
      'The whole farm got a fresh coat of paint: grass now glows in the sun with dew sparkles, trees have a bright sunlit edge, ponds shimmer, soil furrows catch the light, and paths have stepping stones.',
      'Each season wears richer colours - fresher spring greens, deeper summer shade, golden fall fields and cleaner winter snow-light.',
      'Daylight feels alive: a golden wash at dawn, a warm glow at noon, a deeper orange sunset, and cosier lamplight at night with a softer edge around the screen.',
      'Menus are now smooth glass panels with rounded corners and pill buttons that lift when you hover them, and the on-screen clock and buttons got the same frosted-glass finish.'
    ]
  },
  {
    version: '3.6.0',
    date: '2026-11-19',
    title: 'Modern polish: play offline, take a farm photo',
    changes: [
      'The game now installs like a phone app and keeps working with no signal after your first visit. Your farm still saves on this device either way.',
      'Settings gained a Keepsakes shelf: take a photo of your farm exactly as it looks right now, or download a copy of your save file from inside the game.',
      'Keyboard players get a clear gold focus ring, and the game now calms its animations down for anyone whose system asks for reduced motion.',
      'Buttons are easier to tap on phones, scrollbars are slimmer, and zooming is no longer locked off - pinch or Ctrl+plus works the way your browser expects.'
    ]
  },
  {
    version: '3.5.0',
    date: '2026-11-18',
    title: 'The Mega Pack: 100 new features',
    changes: [
      '20 new crops to plant and harvest: dragon fruit, kiwi, date, olive, pomegranate, pawpaw, lychee, mangosteen, quince, medlar, elderberry, redcurrant, boysenberry, mulberry, loquat, sapote, chestnut, walnut, pecan and almond. Seeds are in the Store (H).',
      '15 new animals: ring dove, canary, grouse, guinea pig, hamster, capybara, porcupine, skunk, raccoon, opossum, armadillo, platypus, axolotl, seahorse and octopus - each with its own product to sell.',
      '10 new buildings in the Build menu (B): Grain Silo, Deep Pump, Mushroom Hut, Flower Meadow, Stone Wall, Lamp Row, Rain Barrel, Goat Walk, Duck Marsh and Tree House.',
      '20 new workshop recipes, from Dragon Fruit Salad and Guacamole to Pecan Pie and Olive Oil.',
      '10 new fish in the pond: perch, bluegill, pike, walleye, sturgeon, loach, mirror carp, golden tench, rainbow trout and sunfish - each with its own seasons, weather and hours.',
      '10 new wild forage plants to pick on open ground: wild chives, sorrel, dandelion, wild mint, wild thyme, wild sage, elderflower, chamomile, plantain and verbena.',
      '8 master tools: Obsidian Hoe, Crystal Watering Can, Moon Boots, Titan Bag, Phoenix Charm, Dragon Rod, Aerial Seeder and Obsidian Hammer.',
      '4 new endgame achievements (Harvest Machine, Valley Tycoon, Market Emperor, Grand Artisan), 2 new council letters, and a Mega Pack collection album tracking every new fruit and fish. Press ? for the full guide.'
    ]
  },
  {
    version: '3.4.0',
    date: '2026-11-17',
    title: 'A prologue, a proper map, and a first-week guide that knows it',
    changes: [
      'Starting a new farm now opens with "The Valley That Waited", a four-chapter prologue with its own animated, hand-built scene for each beat, before you design your farmer and step onto the land.',
      'The farmer designer walks through the look one step at a time - You, Face, Hair, Headwear, Outfit and Extras - so each screen stays uncluttered, while the live sprite preview and its front/back/side controls stay in view.',
      'The designer covers a name and pronouns, three body builds, ten skin tones, eye colour and shape, face details such as freckles, blush, a scar or vitiligo, a separate facial-hair slot for stubble, a mustache, goatee or full beard, sixteen hair styles, five outfit styles, shirt patterns, pants, boots, eight hat styles including a headscarf and turban, and accessories from several glasses styles to a hearing aid and an eyepatch - with quick-look presets, a walking animation and a Surprise me button.',
      'Your chosen name and pronouns show on the HUD and the pause screen.',
      'Press P, or tap MAP, to open the farm map in the centre of the screen. Click any spot and the map closes, then your farmer walks the whole way there.',
      'The first-week tutorial now teaches the map right after walking, and the MAP button shows its P shortcut.',
      'M stays the Market key. The map is no longer tied to it.'
    ]
  },
  {
    version: '3.3.0',
    date: '2026-11-16',
    title: 'A guided first week, lost and found, and a finish line',
    changes: [
      'Seven welcome letters now arrive one a day for your first week, each teaching one thing - seeds, watering, sleeping, a coop, the mine, the map and the menus - with small gifts along the way.',
      'A lost and found shelf in the Shipping panel buys back anything valuable that left the farm by mistake, for a small fee. The storehouse keeps it for 28 days.',
      'The bottom of the old mine now holds a treasure room: 5,000 coins and the Summit Key, plus a new achievement for reaching floor 120.',
      'The old farmer visits on the first day of year two and lights up to four candles on his shrine, graded on coins, buildings, animals, bundles, collection, level, ribbons and museum donations. Each candle pays out.',
      'The Stats panel shows the evaluation goals and which candles you have lit, so you can see what is left to do.'
    ]
  },
  {
    version: '3.2.0',
    date: '2026-11-15',
    title: 'Your own farmer, a morning forecast, and a warm welcome back',
    changes: [
      'Design your farmer before a new farm starts: pick skin, hair, shirt and hat, and the sprite you walk around in is redrawn live in the preview.',
      'Every morning a TV forecast rolls the luck of the day - from very good spirits down to low. It really shifts harvest quality and the festival prize pick.',
      'Leave the farm for three days or more and you come back to a welcome-home letter with 60 coins from your neighbours, and a line in the day report saying how long you were gone.',
      'Your chosen look is saved with the farm and comes back on any device you load it on.'
    ]
  },
  {
    version: '3.1.0',
    date: '2026-11-14',
    title: 'Fishing, managing buildings, and a map',
    changes: [
      'Fishing is now a real minigame: hold the reel to keep your hook on a drifting fish until the catch meter fills. A Relaxed pace toggle makes it gentler, and the choice is remembered.',
      'The Build panel has a Manage Buildings section: move anything you placed to a new spot, or remove it for half its cost back. Your farmhouse and any building with an animal inside are protected.',
      'Seeds now sow every empty tilled tile within reach in one click, and three new planting tools widen that patch. Press R by a field gate to harvest the whole field at once.',
      'Winter finally looks like winter: Snow, plus Windy and Fog days, each with its own sky, particles and light. Snow melts into the soil so nothing dries overnight.',
      'Press P for a minimap of the whole farm, then click anywhere on it and your farmer walks the whole way there - round ponds, through gates, around trees - with the route dotted on the ground. Press H, or the HOME button, to jump back to your farmhouse.',
      'Three new tools for sowing: Seed Pouch, Seeder Gloves and Master Broadcaster.'
    ]
  },
  {
    version: '3.0.1',
    date: '2026-11-13',
    title: 'Fences that look right, and open gates',
    changes: [
      'Side fences now stand upright, so the left and right edges of every field read as proper rails instead of lying flat.',
      'The gap along the top of each field is gone: rails are never drawn on a lane, so every opening you can see is an opening you can walk through.',
      'Each field keeps one real gate, on the front edge facing the lane, framed by two matching gate posts with their rails level with the fence.',
      'Villagers stroll further and faster around the yard and the lanes, and they carry on walking a moment after you finish talking to them.',
      'The festival stall no longer stands on top of a field, and the flower beds by the house actually bloom.'
    ]
  },
  {
    version: '3.0.0',
    date: '2026-11-12',
    title: 'Gated fields and lively visitors',
    changes: [
      'Fences are solid now - you can no longer walk through a field fence, and every field has an open gate to walk in by.',
      'The fences are rebuilt as proper timber rails with tall gate posts and a clipped hedge line along each field.',
      'Fields are laid out in a clean grid with wide lanes: four fields in the top row and four in the middle row.',
      'Villagers now stroll around the yard and the lanes near their patch instead of standing still.',
      'Click a villager and they stop walking, turn to face you and chat - no more talking to someone walking away.',
      'The house yard is tidied into a proper front garden, with the path from the door leading down to the main road.'
    ]
  },
  {
    version: '2.9.0',
    date: '2026-11-05',
    title: 'A farm that looks like a farm',
    changes: [
      'The whole farmstead is rebuilt: a proper road grid with a door path from the house and wide lanes between the fields.',
      'Fields now sit in three tidy rows of three, each one fenced with a gate at the front so you can walk straight in.',
      'Your starting field is fenced too - the farm looks finished from day one instead of only fencing land you have not bought.',
      'A garden of flowers around the house, a pond beside the yard, and a large lake east of the fields.',
      'The forest now gathers toward the wild edges and leaves the middle of the farm open, so the walk from field to house is clear.',
      'Two quarries built into the south meadow, one on each side, with the rock nodes cleared and reachable.'
    ]
  },
  {
    version: '2.8.0',
    date: '2026-11-04',
    title: 'A day that has an end',
    changes: [
      'Energy: every job now costs a little energy, and sleep refills it. Running out means the day is done.',
      'Professions: at skill level 5 and 10 you pick one of two paths per skill, such as Tiller or Rancher.',
      'Wild plants appear on open ground each morning and can be picked up for early income.',
      'Crows now eat unprotected crops overnight. A Scarecrow keeps them off the fields around it.',
      'Cooking matters: eating a dish gives a day of faster walking, better harvests or a burst of energy.',
      'Community bundles: bring the village its favourite goods for coins, XP and rare rewards.',
      'A mailbox with letters that arrive as your farm grows, each with a little gift inside.',
      'New Community panel (U) holds the energy bar, professions, bundles and mail.'
    ]
  },
  {
    version: '2.7.0',
    date: '2026-11-03',
    title: 'Orchards and new faces',
    changes: [
      'Thirty-four new crops, including fruit trees that keep fruiting: pear, peach, apple, cherry, lemon, lime, cocoa and more.',
      'New herbs and spices for the southern fields: mint, rosemary, cardamom, turmeric, cassava, taro and mushrooms.',
      'Twenty new animals, from eels and kiwis to bison, highland cows and corgis.',
      'Two bigger homes: the Big Ranch holds eight large animals and the Farm Pond holds eight water animals.'
    ]
  },
  {
    version: '2.6.0',
    date: '2026-11-03',
    title: 'Room to grow',
    changes: [
      'The farm is now much bigger, with open land below the old fields to build on.',
      'Five new fields to buy: Willow, Terrace, Lakeside, Orchard and Sunrise.',
      'Three new ponds for fishing, plus a second quarry with nine more rocks to mine.',
      'New roads across the southern land, so every field and pond is easy to reach.'
    ]
  },
  {
    version: '2.5.0',
    date: '2026-11-03',
    title: 'A much bigger farm',
    changes: [
      'Fifty new crops to grow, from quick radishes to rare saffron and watermelons.',
      'Fifty new animals with their own products, from bees and rabbits to camels and zebras.',
      'Seven new animal homes and many new buildings, including a Stable, Apiary, Aviary and Great Pasture.',
      'Fifty new farm tools that make tilling, watering, walking, fishing, mining and carrying easier.',
      'A new Tools tab in the shop shows every tool, its job and its price.'
    ]
  },
  {
    version: '2.4.2',
    date: '2026-11-02',
    title: 'Conversations at your pace',
    changes: [
      'NPC conversations no longer advance automatically.',
      'After you greet a visitor, press Continue when you are ready to hear their reply.'
    ]
  },
  {
    version: '2.4.1',
    date: '2026-11-02',
    title: 'Cleaner NPC conversations',
    changes: [
      'NPC dialogue stays quiet until you press Talk instead of showing a greeting automatically.',
      'Conversations play out one speaker at a time, with the active avatar highlighted and the listener dimmed.'
    ]
  },
  {
    version: '2.4.0',
    date: '2026-11-02',
    title: 'Shop and building previews',
    changes: [
      'Shop upgrades now show their tool artwork, including new boots and backpack icons.',
      'Build cards preview the building sprite before you place it on the farm.',
      'Animal cards and animal lists show the animal itself instead of its product.'
    ]
  },
  {
    version: '2.3.3',
    date: '2026-11-01',
    title: 'Consistent modal sizing',
    changes: [
      'Game panels now keep a consistent height when switching tabs, with scrolling inside the panel instead of resizing the whole modal.',
      'Scrollbars reserve their space so panel content no longer shifts sideways between tabs.'
    ]
  },
  {
    version: '2.3.2',
    date: '2026-11-01',
    title: 'Face-to-face NPC chats',
    changes: [
      'Talking to a visitor now opens a side-by-side conversation with player and visitor avatars.',
      'Chat responses stay in the NPC speech bubble instead of disappearing as a toast, and the Talk button shows Talked today after your daily chat.'
    ]
  },
  {
    version: '2.3.1',
    date: '2026-11-01',
    title: 'Request-only NPC donations',
    changes: [
      'NPCs now only accept the item requested for their weekly donation instead of any backpack item.',
      'The donation button shows Not available with a missing-item count until you have enough of the requested item.'
    ]
  },
  {
    version: '2.3.0',
    date: '2026-11-01',
    title: 'Living farm graphics pass',
    changes: [
      'Rebuilt the farm ground with seasonal grass fields, path fringes, pond shores, reeds, lily pads, and scattered natural details.',
      'Added layered time-of-day lighting, warm window glows, fireflies, vignette, and stronger rain and storm moods.',
      'Added soft shadows and ambient motion for buildings, trees, crops, animals, villagers, birds, and butterflies.',
      'Added rain splashes, puddles, snowfall, falling leaves, water ripples, harvest sparkles, floating rewards, and tool feedback.',
      'Polished the HUD, hotbar, toasts, and panels with pixel-style typography and richer framing.',
      'Batched the static grass layer so the larger, more detailed farm stays smooth.'
    ]
  },
  {
    version: '2.2.0',
    date: '2026-10-30',
    title: 'Main menu makeover',
    changes: [
      'Rebuilt the menu backdrop with layered hills, winding paths, a pond, crop fields, and a fuller farmstead.',
      'Added swaying trees and flowers, wandering animals, butterflies, birds, drifting clouds, and chimney smoke.',
      'Added time-of-day lighting with sunrise, daylight, dusk, moonlight, stars, and fireflies.',
      'Refined the parchment menu, buttons, hover feedback, and update notes scrolling.'
    ]
  },
  {
    version: '2.1.0',
    date: '2026-10-30',
    title: 'Backpack and quality-of-life update',
    changes: [
      'Added a version and update board to the main menu.',
      'Backpack now supports search, sorting, item locking, and bulk actions.',
      'Gift preview shows how much a villager will like a gift before giving it.',
      'Added ten gameplay improvements, including a Go to Bed menu option.',
      'Settings validation now keeps reduce-flashing preferences in sync.'
    ]
  },
  {
    version: '2.0.0',
    date: '2026-10-27',
    title: 'Complete farming simulation',
    changes: [
      'Collection album, helper automation, seasonal festivals, fishing, mining, and NPCs.',
      'Improved performance, touch controls, and daily market economy.',
      'Polished HUD, panels, and responsive layout for every screen size.',
      'The game canvas now fills the whole window.'
    ]
  },
  {
    version: '1.0.0',
    date: '2026-10-27',
    title: 'First harvest',
    changes: [
      'Initial release with crops, animals, buildings, crafting, quests, and seasons.',
      'Three save slots with autosave and JSON backup and restore.',
      'Procedural pixel art and synthesized audio with no external assets.'
    ]
  }
];
