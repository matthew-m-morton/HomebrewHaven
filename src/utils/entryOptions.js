const ordinal = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

export const SPELL_LEVELS = Array.from({ length: 10 }, (_, n) => ({
  value: n,
  label: n === 0 ? 'Cantrip' : `${ordinal(n)} level`,
}));

export const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];