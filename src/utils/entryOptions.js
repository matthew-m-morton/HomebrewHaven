const ordinal = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

export const SPELL_LEVELS = Array.from({ length: 10 }, (_, n) => ({
  value: n,
  label: n === 0 ? 'Cantrip' : `${ordinal(n)} level`,
}));

export const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];
export const MONSTER_SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
export const RACE_SIZES = ['small', 'medium'];
export const HIT_DICE = [6, 8, 10, 12];

export const CHALLENGE_RATINGS = [
  { value: 0, label: '0' },
  { value: 0.125, label: '1/8' },
  { value: 0.25, label: '1/4' },
  { value: 0.5, label: '1/2' },
  ...Array.from({ length: 30 }, (_, i) => ({ value: i + 1, label: String(i + 1) })),
];

export const ABILITIES = [
  { key: 'str', short: 'STR', label: 'Strength' },
  { key: 'dex', short: 'DEX', label: 'Dexterity' },
  { key: 'con', short: 'CON', label: 'Constitution' },
  { key: 'int', short: 'INT', label: 'Intelligence' },
  { key: 'wis', short: 'WIS', label: 'Wisdom' },
  { key: 'cha', short: 'CHA', label: 'Charisma' },
];

export const SPELLCASTING_ABILITIES = [
  { value: 'int', label: 'Intelligence' },
  { value: 'wis', label: 'Wisdom' },
  { value: 'cha', label: 'Charisma' },
];