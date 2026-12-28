/**
 * Print-friendly Japanese editorial palette shared by every diagram.
 *
 * PORTABILITY: browser-safe constants only.
 */
export const PALETTE = {
  /** Tile ivory face. */
  ivory: '#FDFBF5',
  /** Subtle inner bevel line on the face. */
  bevel: '#D8CDB8',
  /** Crisp rounded outer stroke of the tile face. */
  tileStroke: '#8C7E66',
  /** Editorial jade accent (labels, brackets). Tile backs are yellow, see `back*`. */
  jade: '#2C6E49',
  jadeDeep: '#1F5135',
  jadeFrame: '#3B845B',
  /** Authentic warm Japanese ochre / honey-yellow tile back body. */
  back: '#E2A829',
  /** Deep amber bevel rim visible below upright tiles. */
  backRim: '#B57C10',
  /** Darkest amber outline / shadow of the back body. */
  backShadow: '#9A680B',
  /** Subtle light inner frame on face-down backs. */
  backInner: '#F2C95D',
  /** Highlight border / glow. */
  gold: '#D98A1C',
  goldSoft: '#FDECC8',
  /** Darker gold for small text on white (better print contrast). */
  goldText: '#A8650C',
  /** Table felt accent. */
  felt: '#1E4D3B',
  /** Slightly lighter jade for accents. */
  jadeSoft: '#2C6E49',
  /** Bright vermilion (chapter badges, yakuman). */
  vermilion: '#B53D34',
  sage: '#EDF5F0',
  sageLine: '#B9D4C5',
  /** Typography. */
  ink: '#2B2B2B',
  inkSoft: '#5B5B57',
  inkMuted: '#8C8778',
  paper: '#FFFFFF',
  red: '#B93C3C',
  blue: '#2F5D8A',
  /** Tenbou stick body. */
  bone: '#FCF9F0',
  boneStroke: '#B8AD98',
} as const;

/** Default colors cycled for hand brackets (sequence / triplet / pair ...). */
export const BRACKET_COLORS: readonly string[] = [PALETTE.felt, PALETTE.goldText, PALETTE.red, PALETTE.blue, PALETTE.jade];
