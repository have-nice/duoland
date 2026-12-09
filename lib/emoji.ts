/**
 * Lightweight emoji data + search. No dependency: a curated list is faster to
 * load than an emoji package and keeps the bundle small.
 *
 * Each entry is "char|name|keywords"; the parser below expands them once.
 */

export type EmojiCategoryId = "recent" | "love" | "faces" | "cute" | "nature" | "food" | "symbols";

export type EmojiEntry = {
  char: string;
  name: string;
  keywords: string;
  category: EmojiCategoryId;
};

const RAW: Record<Exclude<EmojiCategoryId, "recent">, { label: string; icon: string; items: string[] }> = {
  love: {
    label: "Love",
    icon: "❤️",
    items: [
      "❤️|red heart|love,heart",
      "🩷|pink heart|love,pink,heart",
      "💜|purple heart|love,heart,violet",
      "🤍|white heart|love,heart,white",
      "🖤|black heart|love,heart,dark",
      "💖|sparkling heart|love,heart,sparkle",
      "💘|heart with arrow|love,crush",
      "💝|heart with ribbon|love,gift",
      "💞|revolving hearts|love,together",
      "💓|beating heart|love,pulse",
      "🥰|smiling face with hearts|love,adore,smile",
      "😍|heart eyes|love,crush",
      "😘|kiss|love,kiss",
      "😚|kissing closed eyes|kiss,love",
      "🫶|heart hands|love,cute",
      "🫂|hug|hug,comfort",
      "💌|love letter|letter,message",
      "🌹|rose|flower,love",
      "💐|bouquet|flower,gift",
      "💍|ring|promise,commitment",
      "🧡|orange heart|love,heart",
      "💕|two hearts|love,heart",
    ],
  },
  faces: {
    label: "Faces",
    icon: "😊",
    items: [
      "😊|smiling|happy,smile",
      "😄|grin|happy,laugh",
      "😂|tears of joy|laugh,lol",
      "🤣|rolling on floor laughing|laugh,lol",
      "🥹|holding back tears|emotional,moved",
      "😭|crying|loudly,sad,tears",
      "🥺|pleading|please,cute",
      "😔|pensive|sad,down",
      "😴|sleeping|tired,sleep",
      "😪|sleepy|tired",
      "🤒|sick|ill,fever",
      "🥲|tear smile|happy,sad",
      "😌|relieved|calm,peace",
      "😮|surprised|wow,shock",
      "🤭|giggle|shy,laugh",
      "🙈|see no evil|shy,embarrassed",
      "🙃|upside down|silly,joke",
      "😉|wink|playful,flirt",
      "😑|expressionless|meh",
      "🫠|melting|hot,overwhelmed",
      "😤|triumph|proud,angry",
      "🤔|thinking|hmm,idea",
    ],
  },
  cute: {
    label: "Cute",
    icon: "🧸",
    items: [
      "🧸|teddy bear|bear,toy",
      "🐻|bear|animal",
      "🐰|rabbit|bunny,animal",
      "🐱|cat|kitten,animal",
      "🐶|dog|puppy,animal",
      "🐥|chick|bird,baby",
      "🦋|butterfly|wings,insect",
      "✨|sparkles|magic,shine",
      "💫|dizzy|star,sparkle",
      "⭐|star|favourite",
      "🌙|crescent moon|night,sleep",
      "🫧|bubbles|clean,float",
      "🎀|ribbon|bow,gift",
      "🧁|cupcake|sweet,desert",
      "🍓|strawberry|fruit,sweet",
      "🍰|cake|birthday,sweet",
      "☕|coffee|drink,morning",
      "🧋|bubble tea|drink,sweet",
      "🎧|headphones|music,listen",
      "📖|open book|read,story",
      "🕯️|candle|light,cozy",
      "🪄|magic wand|magic,wish",
    ],
  },
  nature: {
    label: "Nature",
    icon: "🌿",
    items: [
      "🌿|herb|leaf,plant",
      "🌸|cherry blossom|flower,pink",
      "🌻|sunflower|flower,sun",
      "🌷|tulip|flower,spring",
      "🍀|four leaf clover|luck",
      "🌊|wave|sea,ocean",
      "🌧️|rain|weather,cloud",
      "⛅|sun behind cloud|weather",
      "❄️|snowflake|cold,winter",
      "🔥|fire|hot,lit",
      "🌈|rainbow|weather,colour",
      "🌌|milky way|stars,space",
      "🪐|ringed planet|space,saturn",
      "🌠|shooting star|wish,night",
      "🌱|seedling|grow,plant",
      "🌵|cactus|plant,desert",
    ],
  },
  food: {
    label: "Food",
    icon: "🍜",
    items: [
      "🍜|ramen|noodles,food",
      "🍕|pizza|food,dinner",
      "🍣|sushi|food,japanese",
      "🥟|dumpling|food",
      "🍦|ice cream|sweet,cold",
      "🍫|chocolate|sweet",
      "🍿|popcorn|movie,snack",
      "🥐|croissant|breakfast,bread",
      "🍳|cooking|breakfast,egg",
      "🥗|salad|healthy",
      "🍷|wine|drink,evening",
      "🫖|tea pot|tea,drink",
    ],
  },
  symbols: {
    label: "Symbols",
    icon: "✦",
    items: [
      "✦|four pointed star|star,sparkle",
      "💜|purple heart|love,heart",
      "✅|check mark|done,yes",
      "❌|cross mark|no,wrong",
      "❗|exclamation|important",
      "❓|question|ask",
      "🔒|lock|private,sealed",
      "🔑|key|access",
      "🌐|globe|world",
      "🎮|game controller|play,game",
      "🎲|dice|chance,game",
      "🎵|music note|song",
      "📷|camera|photo",
      "🔔|bell|notify",
      "🎁|gift|present",
      "🕰️|mantelpiece clock|time",
      "☁️|cloud|weather",
      "🌠|shooting star|wish",
    ],
  },
};

export const EMOJI_GROUPS: { id: EmojiCategoryId; label: string; icon: string; entries: EmojiEntry[] }[] = [
  { id: "recent", label: "Recent", icon: "🕘", entries: [] },
  ...(Object.keys(RAW) as Exclude<EmojiCategoryId, "recent">[]).map((id) => ({
    id,
    label: RAW[id].label,
    icon: RAW[id].icon,
    entries: RAW[id].items.map((item) => {
      const [char, name, keywords] = item.split("|");
      return { char, name, keywords: keywords ?? "", category: id };
    }),
  })),
];

export const ALL_EMOJIS: EmojiEntry[] = EMOJI_GROUPS.filter((group) => group.id !== "recent").flatMap(
  (group) => group.entries,
);

export function searchEmojis(query: string): EmojiEntry[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  return ALL_EMOJIS.filter(
    (entry) =>
      entry.name.includes(term) || entry.keywords.includes(term) || entry.char === term,
  ).slice(0, 60);
}

const RECENT_KEY = "duoland:recent-emojis";
const RECENT_LIMIT = 18;

export function getRecentEmojis(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(char: string): void {
  try {
    const next = [char, ...getRecentEmojis().filter((item) => item !== char)].slice(0, RECENT_LIMIT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: recents simply stay empty.
  }
}
