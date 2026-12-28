/**
 * Public types of the Riichi rules engine.
 *
 * PORTABILITY: everything in `src/rules/` must stay 100% browser-compatible (no Node imports).
 */

import type { FaceTileCode, ParsedHand, WindCode } from '../tiles/index.js';

export type WinType = 'tsumo' | 'ron';
export type PlayerCount = 3 | 4;

/** Wait shape of the group completed by the winning tile. */
export type WaitShape = 'ryanmen' | 'shanpon' | 'kanchan' | 'penchan' | 'tanki';

/** A declared (called or closed-kan) meld, as the rules engine sees it. */
export interface RulesMeld {
  kind: 'chi' | 'pon' | 'kan' | 'kakan';
  /** Physical tiles (red fives allowed). Chi/pon: 3 tiles, kan/kakan: 4 tiles. */
  tiles: FaceTileCode[];
  /** Only meaningful for `kan`: `true` = ankan (concealed kan, the hand stays closed). */
  closed?: boolean;
}

/** Explicit hand object accepted by every engine function. */
export interface RulesHand {
  /** Standing (concealed) tiles, excluding the winning tile. */
  concealed: FaceTileCode[];
  /** The winning (or 14th drawn) tile, if any. */
  winningTile?: FaceTileCode;
  /** How the winning tile was obtained, if known (overridden by the context's `winType`). */
  winType?: WinType;
  melds?: RulesMeld[];
  /** Number of peeled North tiles (sanma nukidora). Never part of the hand shape. */
  kita?: number;
}

/** Normalized internal form of a {@link RulesHand}. */
export interface HandModel {
  concealed: FaceTileCode[];
  winningTile?: FaceTileCode;
  winType?: WinType;
  melds: RulesMeld[];
  kita: number;
}

/**
 * Any hand input: a tile DSL string (`'123m456p789s1122z+ron(2z)'`), a {@link ParsedHand},
 * a {@link RulesHand}, or a plain list of concealed tiles (for winning hands the last tile is the winning tile).
 */
export type HandInput = string | ParsedHand | RulesHand | readonly FaceTileCode[];

export type GroupType = 'sequence' | 'triplet' | 'kan' | 'pair';
export type DeclaredMeldKind = 'chi' | 'pon' | 'kan' | 'closed_kan' | 'kakan';

export interface HandGroup {
  type: GroupType;
  /** Normalized tile kinds (red fives become plain fives). */
  tiles: FaceTileCode[];
  /** Lowest normalized tile of the group. */
  first: FaceTileCode;
  /** Called from another player (chi, pon, open kan, kakan). Closed kans are NOT open. */
  open: boolean;
  /** Declared on the table (called melds and closed kans). */
  fromMeld: boolean;
  meldKind?: DeclaredMeldKind;
  /** This group was completed by the winning tile. */
  winning: boolean;
}

export type HandForm = 'standard' | 'chiitoitsu' | 'kokushi';

export interface Decomposition {
  form: HandForm;
  /** Sequences, triplets and kans (concealed and declared). Empty for chiitoitsu/kokushi. */
  mentsu: HandGroup[];
  /** The pair for standard/kokushi; null for chiitoitsu. */
  pair: HandGroup | null;
  /** All pairs (1 for standard/kokushi, 7 for chiitoitsu). */
  pairs: HandGroup[];
  wait: WaitShape;
  /** Normalized winning tile. */
  winningTile: FaceTileCode;
  /** No open melds (closed kans keep the hand closed). */
  isClosed: boolean;
  /** Kokushi 13-sided wait (juusanmen). */
  thirteenSidedWait: boolean;
  /** Every normalized tile of the hand shape, kans contributing 4 tiles. */
  tiles: FaceTileCode[];
}

export type YakuId =
  | 'riichi'
  | 'double_riichi'
  | 'ippatsu'
  | 'menzen_tsumo'
  | 'tanyao'
  | 'pinfu'
  | 'iipeikou'
  | 'yakuhai_white'
  | 'yakuhai_green'
  | 'yakuhai_red'
  | 'yakuhai_seat'
  | 'yakuhai_round'
  | 'rinshan_kaihou'
  | 'haitei_raoyue'
  | 'houtei_raoyui'
  | 'chiitoitsu'
  | 'sanshoku_doujun'
  | 'ittsuu'
  | 'chanta'
  | 'toitoi'
  | 'sanankou'
  | 'sanshoku_doukou'
  | 'sankantsu'
  | 'honroutou'
  | 'shousangen'
  | 'honitsu'
  | 'junchan'
  | 'ryanpeikou'
  | 'chinitsu'
  | 'kokushi_musou'
  | 'suuankou'
  | 'daisangen'
  | 'shousuushii'
  | 'daisuushii'
  | 'tsuuiisou'
  | 'chinroutou'
  | 'ryuuiisou'
  | 'chuuren_poutou'
  | 'suukantsu';

export interface YakuDefinition {
  name: string;
  /** Han when the hand is closed. */
  closedHan: number;
  /** Han when the hand is open; `0` = closed-only yaku. */
  openHan: number;
  yakuman?: boolean;
}

export interface YakuEntry {
  id: YakuId;
  name: string;
  han: number;
  yakuman: boolean;
}

/** Situation of a win. */
export interface WinContext {
  seatWind: WindCode;
  roundWind: WindCode;
  /** Falls back to the hand's `tsumo(...)`/`ron(...)` clause, then `'ron'`. */
  winType?: WinType;
  isRiichi?: boolean;
  isDoubleRiichi?: boolean;
  isIppatsu?: boolean;
  doraIndicators?: FaceTileCode[];
  uraDoraIndicators?: FaceTileCode[];
  /** Peeled North tiles; falls back to the hand's `kita` melds. */
  kitaCount?: number;
  isSanma?: boolean;
  isRinshan?: boolean;
  isHaitei?: boolean;
  isHoutei?: boolean;
  /** Count red fives as aka-dora (default `true`). */
  akaDora?: boolean;
  /** Fu for a pair of the double wind (seat = round). Default `4` (Tenhou / M-League / EMA). */
  doubleWindPairFu?: 2 | 4;
  /** Round 4 han 30 fu and 3 han 60 fu up to mangan (default `false`). */
  kiriageMangan?: boolean;
}

export interface DoraCount {
  dora: number;
  uraDora: number;
  akaDora: number;
  kita: number;
  total: number;
}

export interface FuPart {
  source: string;
  fu: number;
}

export interface FuResult {
  /** Final fu (rounded up to 10, except chiitoitsu's 25). */
  fu: number;
  /** Fu before rounding. */
  rawFu: number;
  breakdown: FuPart[];
  isPinfuShape: boolean;
}

export type LimitName = 'none' | 'mangan' | 'haneman' | 'baiman' | 'sanbaiman' | 'yakuman';

export interface ScoreOptions {
  han: number;
  fu: number;
  isDealer: boolean;
  winType: WinType;
  players?: PlayerCount;
  honba?: number;
  riichiSticks?: number;
  /** Number of yakuman (≥1 forces base 8000 × count). */
  yakumanCount?: number;
  kiriageMangan?: boolean;
}

export interface ScoreResult {
  han: number;
  fu: number;
  basePoints: number;
  limit: LimitName;
  isDealer: boolean;
  winType: WinType;
  players: PlayerCount;
  honba: number;
  /** Ron: what the discarder pays (honba included). */
  ron?: number;
  /** Tsumo: per-player payments (honba included). `dealer` is null when the winner is the dealer. */
  tsumo?: { dealer: number | null; nonDealer: number; payers: number };
  /** Every individual payment to the winner. */
  payments: number[];
  /** Sum of payments (honba included, riichi sticks excluded). */
  total: number;
  /** `total` plus 1000 per riichi stick on the table. */
  totalWithSticks: number;
  /** Conventional notation: `8000`, `4000 all`, `2000/4000`. */
  label: string;
}

export interface YakuDetection {
  /** At least one valid decomposition exists. */
  isWinningShape: boolean;
  /** Highest-scoring decomposition (null when the shape is not a winning hand). */
  decomposition: Decomposition | null;
  decompositions: Decomposition[];
  yaku: YakuEntry[];
  /** Han from yaku only (dora excluded). */
  yakuHan: number;
  yakumanCount: number;
  dora: DoraCount;
  /** Total han incl. dora (0 when the hand has no yaku; 13 × yakuman count for yakuman). */
  han: number;
  fu: number;
  fuBreakdown: FuPart[];
  /** Dora never count: true only when a real yaku is present. */
  hasYaku: boolean;
  winType: WinType;
  isDealer: boolean;
}

export interface TableSnapshot {
  hand?: HandInput;
  /** Extra declared melds belonging to the hand (in addition to the hand's own melds). */
  melds?: RulesMeld[];
  doraIndicators?: FaceTileCode[];
  uraDoraIndicators?: FaceTileCode[];
  /** All visible discards (any players), flattened. */
  discards?: FaceTileCode[];
  /** Peeled North tiles; falls back to the hand's kita melds. */
  kita?: number;
}

export type HandSizeMode = 'any' | 'complete' | 'waiting' | 'none';

export interface ValidateOptions {
  /** `complete` = 5/8/11/14, `waiting` = 4/7/10/13, `any` = either (default), `none` = skip. */
  handSize?: HandSizeMode;
  /** Reject 2m–8m (removed from the 3-player set). */
  isSanma?: boolean;
}

export type ValidationIssueCode =
  | 'invalid_hand'
  | 'invalid_meld'
  | 'too_many_copies'
  | 'duplicate_red_five'
  | 'invalid_hand_size'
  | 'too_many_kans'
  | 'sanma_tile';

export interface ValidationIssue {
  code: ValidationIssueCode;
  message: string;
  tile?: FaceTileCode;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  /** Physical copies per normalized kind (red fives counted as fives). */
  counts: Partial<Record<FaceTileCode, number>>;
  redFives: { m: number; p: number; s: number };
  /** Hand tiles counted with kans as 3 and kita excluded (null without a hand). */
  effectiveHandSize: number | null;
  totalPhysicalTiles: number;
}

export interface EvaluateOptions extends WinContext {
  players?: PlayerCount;
  honba?: number;
  riichiSticks?: number;
  /** Visible discards, used only for physical tile-count validation. */
  discards?: FaceTileCode[];
  /** Skip the physical tile-count validation step. */
  skipValidation?: boolean;
}

export interface HandEvaluation extends YakuDetection {
  valid: boolean;
  issues: ValidationIssue[];
  score: ScoreResult | null;
}
