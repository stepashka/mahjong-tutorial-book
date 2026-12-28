/**
 * Schemas for language-agnostic structure files: `content/book.yaml`, `content/compass.yaml`,
 * `content/chapters/*.yaml`. All human text lives in locale files and is referenced via `...Key`.
 */
import { z } from 'zod';
import { CalloutVariantSchema, YakuTierSchema } from './locale.js';
import { FaceTileCodeSchema, HexColorSchema, IdSchema, KeySchema, NonEmptyString, SupportedLangSchema, TileCodeSchema, TileDslSchema } from './common.js';

// ---------------------------------------------------------------------------
// book.yaml
// ---------------------------------------------------------------------------

export const BookContentSchema = z
  .object({
    id: IdSchema,
    version: NonEmptyString,
    languages: z.array(SupportedLangSchema).min(1),
    coverTiles: z.array(TileCodeSchema).default([]),
    chapters: z
      .array(IdSchema)
      .min(1, 'the book needs at least one chapter')
      .superRefine((ids, ctx) => {
        const seen = new Set<string>();
        ids.forEach((id, i) => {
          if (seen.has(id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i], message: `duplicate chapter "${id}"` });
          seen.add(id);
        });
      }),
  })
  .strict();
export type BookContent = z.infer<typeof BookContentSchema>;

// ---------------------------------------------------------------------------
// compass.yaml (structure)
// ---------------------------------------------------------------------------

export const COMPASS_ICONS = ['dice', 'wall', 'count', 'dead_wall', 'deal', 'tiles', 'no_chii', 'kita', 'tenbou', 'marker'] as const;
export const CompassIconSchema = z.enum(COMPASS_ICONS);
export type CompassIcon = z.infer<typeof CompassIconSchema>;

const CompassItemSchema = z
  .object({
    id: IdSchema,
    icon: CompassIconSchema,
    /** Optional mini tiles shown on the card (e.g. `['2m', '8m']`, `['4z']`). */
    tiles: z.array(TileCodeSchema).max(6).optional(),
  })
  .strict();

export const CompassContentSchema = z
  .object({
    id: IdSchema,
    version: NonEmptyString,
    languages: z.array(SupportedLangSchema).min(1),
    pages: z
      .object({
        '4p': z
          .object({
            faceSeats: z.boolean().default(false),
            setupSteps: z.array(CompassItemSchema).min(1).max(6),
            rotationTileWidth: z.number().positive().max(80).optional(),
          })
          .strict(),
        '3p': z
          .object({
            faceSeats: z.boolean().default(false),
            reminders: z.array(CompassItemSchema).min(1).max(6),
            rotationTileWidth: z.number().positive().max(80).optional(),
          })
          .strict(),
      })
      .strict(),
  })
  .strict();
export type CompassContent = z.infer<typeof CompassContentSchema>;

// ---------------------------------------------------------------------------
// Chapter blocks
// ---------------------------------------------------------------------------

const TileWidth = z.number().positive().max(120);

export const HeadingBlockSchema = z.object({ type: z.literal('heading'), level: z.union([z.literal(2), z.literal(3)]), textKey: KeySchema }).strict();

export const ParagraphBlockSchema = z.object({ type: z.literal('paragraph'), textKey: KeySchema }).strict();

export const ListBlockSchema = z.object({ type: z.literal('list'), ordered: z.boolean().optional(), itemsKey: KeySchema }).strict();

export const CalloutBlockSchema = z
  .object({ type: z.literal('callout'), variant: CalloutVariantSchema, titleKey: KeySchema, bodyKeys: z.array(KeySchema).min(1) })
  .strict();

export const TileRowItemSchema = z
  .object({
    tile: TileCodeSchema,
    captionKey: KeySchema.optional(),
    subcaptionKey: KeySchema.optional(),
    highlighted: z.boolean().optional(),
    rotated: z.boolean().optional(),
    dimmed: z.boolean().optional(),
    badgeKey: KeySchema.optional(),
    gapBefore: z.number().min(0).max(200).optional(),
  })
  .strict();

export const TileRowBlockSchema = z
  .object({
    type: z.literal('tile_row'),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    tileWidth: TileWidth.optional(),
    wrapAfter: z.number().int().positive().optional(),
    showCaptions: z.boolean().optional(),
    items: z.array(TileRowItemSchema).min(1),
  })
  .strict();

export const HandBracketSchema = z
  .object({
    startIndex: z.number().int().min(0),
    endIndex: z.number().int().min(0),
    labelKey: KeySchema,
    color: HexColorSchema.optional(),
  })
  .strict()
  .refine((b) => b.endIndex >= b.startIndex, { message: 'endIndex must be >= startIndex', path: ['endIndex'] });

export const HandDiagramBlockSchema = z
  .object({
    type: z.literal('hand_diagram'),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    dsl: TileDslSchema,
    tileWidth: TileWidth.optional(),
    showCaptions: z.boolean().optional(),
    drawnLabelKey: KeySchema.optional(),
    brackets: z.array(HandBracketSchema).optional(),
  })
  .strict();

export const MnemonicGridBlockSchema = z
  .object({
    type: z.literal('mnemonic_grid'),
    titleKey: KeySchema.optional(),
    introKey: KeySchema.optional(),
    columns: z.union([z.literal(2), z.literal(3)]).optional(),
    items: z
      .array(z.object({ tile: TileCodeSchema, nameKey: KeySchema, readingKey: KeySchema.optional(), mnemonicKey: KeySchema }).strict())
      .min(1),
  })
  .strict();

export const BoxInventoryItemSchema = z
  .object({
    tile: TileCodeSchema.optional(),
    tiles: z.array(TileCodeSchema).min(1).max(10).optional(),
    icon: z.enum(['dice', 'tenbou', 'marker']).optional(),
    nameKey: KeySchema,
    countKey: KeySchema,
    descKey: KeySchema,
  })
  .strict()
  .refine((item) => [item.tile, item.tiles, item.icon].filter((v) => v !== undefined).length === 1, {
    message: 'each inventory item needs exactly one of "tile", "tiles" or "icon"',
  });

export const BoxInventoryBlockSchema = z
  .object({ type: z.literal('box_inventory'), titleKey: KeySchema.optional(), items: z.array(BoxInventoryItemSchema).min(1) })
  .strict();

export const TenbouDiagramBlockSchema = z
  .object({
    type: z.literal('tenbou_diagram'),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    /** Optional record key with `title`, `value10000`..`value100`, `nickname10000`..`nickname100`. */
    labelsKey: KeySchema.optional(),
    counts: z
      .object({
        tenThousand: z.number().int().min(0).optional(),
        fiveThousand: z.number().int().min(0).optional(),
        oneThousand: z.number().int().min(0).optional(),
        oneHundred: z.number().int().min(0).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const DeadWallDiagramBlockSchema = z
  .object({
    type: z.literal('dead_wall_diagram'),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    doraIndicator: FaceTileCodeSchema,
    /** Record key with `deadWall`, `doraIndicator`, `replacement`, `liveWall`, optional `kanDora`, `dora`. */
    labelsKey: KeySchema,
  })
  .strict();

export const DoraCycleDiagramBlockSchema = z
  .object({
    type: z.literal('dora_cycle_diagram'),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    /** Record key with `numbersTitle`, `windsTitle`, `dragonsTitle` and optional extras. */
    labelsKey: KeySchema,
  })
  .strict();

export const TableBlockSchema = z
  .object({ type: z.literal('table'), titleKey: KeySchema.optional(), captionKey: KeySchema.optional(), headersKey: KeySchema, rowsKey: KeySchema })
  .strict();

export const TrainingGameBlockSchema = z
  .object({
    type: z.literal('training_game'),
    id: IdSchema,
    titleKey: KeySchema,
    subtitleKey: KeySchema.optional(),
    playersKey: KeySchema,
    goalKey: KeySchema,
    setupKeys: z.array(KeySchema).min(1),
    rulesKeys: z.array(KeySchema).min(1),
    winConditionKey: KeySchema,
    exampleHandDsl: TileDslSchema.optional(),
    exampleCaptionKey: KeySchema.optional(),
  })
  .strict();

export const PUZZLE_QUESTION_TYPES = ['wait', 'valid_hand', 'identify', 'yaku', 'score', 'general'] as const;

export const PuzzleSchema = z
  .object({
    id: IdSchema,
    promptKey: KeySchema,
    handDsl: TileDslSchema.optional(),
    tiles: z.array(TileCodeSchema).min(1).optional(),
    showCaptions: z.boolean().optional(),
    questionType: z.enum(PUZZLE_QUESTION_TYPES).optional(),
    acceptedAnswers: z.array(NonEmptyString).optional(),
    answerKey: KeySchema,
    explanationKey: KeySchema,
    choices: z.array(
      z.object({
        label: NonEmptyString,
        tile: TileCodeSchema.optional(),
        tiles: z.array(TileCodeSchema).min(1).max(6).optional(),
      }).strict().refine((c) => Boolean(c.tile) !== Boolean(c.tiles), { message: 'each choice needs tile or tiles (not both)' }),
    ).min(2).max(6).optional(),
  })
  .strict();

export const PuzzleSetBlockSchema = z
  .object({
    type: z.literal('puzzle_set'),
    id: IdSchema,
    titleKey: KeySchema,
    introKey: KeySchema.optional(),
    puzzles: z
      .array(PuzzleSchema)
      .min(1)
      .superRefine((puzzles, ctx) => {
        const seen = new Set<string>();
        puzzles.forEach((p, i) => {
          if (seen.has(p.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'id'], message: `duplicate puzzle id "${p.id}"` });
          seen.add(p.id);
        });
      }),
  })
  .strict();

export const YakuCatalogBlockSchema = z
  .object({
    type: z.literal('yaku_catalog'),
    titleKey: KeySchema.optional(),
    introKey: KeySchema.optional(),
    tiers: z.array(YakuTierSchema).min(1).optional(),
  })
  .strict();

export const GlossaryBlockSchema = z
  .object({ type: z.literal('glossary_block'), titleKey: KeySchema.optional(), introKey: KeySchema.optional() })
  .strict();

export const TableSetupBlockSchema = z
  .object({
    type: z.literal('table_setup'),
    mode: z.enum(['pile', 'first_turn', 'called_meld', 'full_wall']),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    labelsKey: KeySchema,
    handCount: z.number().int().min(1).max(14).optional(),
    openHands: z.array(z.array(FaceTileCodeSchema)).optional(),
    bottomHand: z.array(FaceTileCodeSchema).optional(),
    callKind: z.enum(['chii', 'pon']).optional(),
    callerFrom: z.enum(['left', 'across', 'right']).optional(),
    meldTiles: z.tuple([FaceTileCodeSchema, FaceTileCodeSchema, FaceTileCodeSchema]).optional(),
    doraIndicator: FaceTileCodeSchema.optional(),
  })
  .strict();

export const WallBuildStripBlockSchema = z
  .object({
    type: z.literal('wall_build_strip'),
    titleKey: KeySchema.optional(),
    captionKey: KeySchema.optional(),
    labelsKey: KeySchema,
  })
  .strict();

export const ChapterBlockSchema = z.discriminatedUnion('type', [
  HeadingBlockSchema,
  ParagraphBlockSchema,
  ListBlockSchema,
  CalloutBlockSchema,
  TileRowBlockSchema,
  HandDiagramBlockSchema,
  MnemonicGridBlockSchema,
  BoxInventoryBlockSchema,
  TenbouDiagramBlockSchema,
  DeadWallDiagramBlockSchema,
  DoraCycleDiagramBlockSchema,
  TableBlockSchema,
  TrainingGameBlockSchema,
  PuzzleSetBlockSchema,
  YakuCatalogBlockSchema,
  GlossaryBlockSchema,
  TableSetupBlockSchema,
  WallBuildStripBlockSchema,
]);
export type ChapterBlock = z.infer<typeof ChapterBlockSchema>;
export type ChapterBlockType = ChapterBlock['type'];
export type BlockOf<T extends ChapterBlockType> = Extract<ChapterBlock, { type: T }>;

export const ChapterContentSchema = z
  .object({
    id: IdSchema,
    stepNumber: z.number().int().min(1).max(12).nullable(),
    titleKey: KeySchema,
    subtitleKey: KeySchema,
    introKey: KeySchema.optional(),
    /** Optional badge override for unnumbered chapters (defaults to ui.welcomeLabel / ui.appendixLabel). */
    badgeKey: KeySchema.optional(),
    showTileCaptions: z.boolean().default(false),
    blocks: z.array(ChapterBlockSchema),
  })
  .strict();
export type ChapterContent = z.infer<typeof ChapterContentSchema>;

// ---------------------------------------------------------------------------
// yaku-catalog.yaml
// ---------------------------------------------------------------------------

const WindTileSchema = z.enum(['1z', '2z', '3z', '4z']);

export const YakuEntrySchema = z
  .object({
    id: IdSchema,
    tier: YakuTierSchema,
    japanese: NonEmptyString,
    romaji: NonEmptyString,
    /** Han when closed (13 for yakuman, 26 for double yakuman). */
    closedHan: z.number().int().min(1).max(26),
    /** Han when open, or `null` when the yaku is closed-only. */
    openHan: z.number().int().min(1).max(26).nullable(),
    /** Example 14-tile winning hand. */
    dsl: TileDslSchema,
    seatWind: WindTileSchema.optional(),
    roundWind: WindTileSchema.optional(),
    winType: z.enum(['tsumo', 'ron']).optional(),
    isRiichi: z.boolean().optional(),
    isIppatsu: z.boolean().optional(),
    doraIndicators: z.array(FaceTileCodeSchema).max(5).optional(),
    uraDoraIndicators: z.array(FaceTileCodeSchema).max(5).optional(),
    showCaptions: z.boolean().optional(),
    /** Bracket labels are looked up in `locales/{lang}/yaku.yaml` -> `bracketLabels`. */
    brackets: z.array(HandBracketSchema).optional(),
  })
  .strict()
  .refine((y) => y.openHan === null || y.openHan <= y.closedHan, { message: 'openHan cannot exceed closedHan', path: ['openHan'] });
export type YakuEntry = z.infer<typeof YakuEntrySchema>;

export const YakuCatalogContentSchema = z
  .object({
    id: IdSchema,
    version: NonEmptyString,
    languages: z.array(SupportedLangSchema).min(1),
    yaku: z
      .array(YakuEntrySchema)
      .min(1)
      .superRefine((list, ctx) => {
        const seen = new Set<string>();
        list.forEach((y, i) => {
          if (seen.has(y.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'id'], message: `duplicate yaku id "${y.id}"` });
          seen.add(y.id);
        });
      }),
  })
  .strict();
export type YakuCatalogContent = z.infer<typeof YakuCatalogContentSchema>;

// ---------------------------------------------------------------------------
// cheat-sheet-yaku.yaml
// ---------------------------------------------------------------------------

export const CheatSheetContentSchema = z
  .object({
    id: IdSchema,
    version: NonEmptyString,
    languages: z.array(SupportedLangSchema).min(1),
    doraIndicator: FaceTileCodeSchema,
    tiers: z.array(YakuTierSchema).min(1),
  })
  .strict();
export type CheatSheetContent = z.infer<typeof CheatSheetContentSchema>;
