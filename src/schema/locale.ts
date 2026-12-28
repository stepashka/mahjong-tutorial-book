/**
 * Schemas for translatable locale files: `locales/{lang}/*.yaml`.
 */
import { z } from 'zod';
import { isFaceTile } from '../tiles/index.js';
import { NonEmptyString } from './common.js';

// ---------------------------------------------------------------------------
// names.yaml
// ---------------------------------------------------------------------------

export const NAME_KEYS = ['player1', 'player2', 'player3', 'player4', 'grandma', 'grandpa'] as const;
export type NameKey = (typeof NAME_KEYS)[number];

/** Grammatical case suffixes allowed on family-name placeholders (used by Russian: `{player2_gen}`). */
export const NAME_CASES = ['gen', 'dat', 'acc', 'ins', 'prep'] as const;
export type NameCase = (typeof NAME_CASES)[number];

/** Matches a case-inflected family-name key such as `player2_gen` or `grandpa_ins`. */
export const NAME_CASE_KEY_RE = /^(player1|player2|player3|player4|grandma|grandpa)_(gen|dat|acc|ins|prep)$/;

/** Strips a grammatical case suffix from a family-name placeholder: `player2_gen` -> `player2`. */
export function baseNameKey(key: string): string {
  const m = NAME_CASE_KEY_RE.exec(key);
  return m ? (m[1] ?? key) : key;
}

export const NamesLocaleSchema = z
  .object({
    player1: NonEmptyString,
    player2: NonEmptyString,
    player3: NonEmptyString,
    player4: NonEmptyString,
    grandma: NonEmptyString,
    grandpa: NonEmptyString,
  })
  .catchall(NonEmptyString)
  .superRefine((names, ctx) => {
    for (const key of Object.keys(names)) {
      if ((NAME_KEYS as readonly string[]).includes(key) || NAME_CASE_KEY_RE.test(key)) continue;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `unknown name key "${key}" (allowed: ${NAME_KEYS.join(', ')} and case forms like player2_gen / player2_dat / player2_acc / player2_ins / player2_prep)`,
      });
    }
  });
export type NamesLocale = z.infer<typeof NamesLocaleSchema>;

// ---------------------------------------------------------------------------
// ui.yaml
// ---------------------------------------------------------------------------

export const CALLOUT_VARIANTS = ['family_scene', 'tip', 'poker_bridge', 'watch_out', 'rule_box'] as const;
export const CalloutVariantSchema = z.enum(CALLOUT_VARIANTS);
export type CalloutVariant = z.infer<typeof CalloutVariantSchema>;

export const TileCaptionsSchema = z.record(z.string(), NonEmptyString).superRefine((map, ctx) => {
  for (const key of Object.keys(map)) {
    if (!isFaceTile(key)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `"${key}" is not a face tile code (1-9/0 + m|p|s, 1-7z)` });
    }
  }
});

export const TenbouUiLabelsSchema = z
  .object({
    title: NonEmptyString.optional(),
    values: z.object({ 10000: NonEmptyString, 5000: NonEmptyString, 1000: NonEmptyString, 100: NonEmptyString }).partial().optional(),
    nicknames: z.object({ 10000: NonEmptyString, 5000: NonEmptyString, 1000: NonEmptyString, 100: NonEmptyString }).partial().optional(),
  })
  .strict();

export const UiLocaleSchema = z
  .object({
    bookTitle: NonEmptyString,
    bookSubtitle: NonEmptyString,
    editionBadge: NonEmptyString,
    familyLine: NonEmptyString,
    tocTitle: NonEmptyString,
    pagePrefix: z.string(),
    stepLabel: NonEmptyString.refine((s) => s.includes('{n}'), 'stepLabel must contain the "{n}" placeholder'),
    welcomeLabel: NonEmptyString,
    /** Badge for unnumbered chapters other than the welcome chapter (e.g. "Appendix"). */
    appendixLabel: NonEmptyString.optional(),
    calloutLabels: z.object({
      family_scene: NonEmptyString,
      tip: NonEmptyString,
      poker_bridge: NonEmptyString,
      watch_out: NonEmptyString,
      rule_box: NonEmptyString,
    }).strict(),
    trainingGameLabels: z.object({
      heading: NonEmptyString,
      players: NonEmptyString,
      goal: NonEmptyString,
      setup: NonEmptyString,
      rules: NonEmptyString,
      winCondition: NonEmptyString,
    }).strict(),
    puzzleLabels: z.object({
      heading: NonEmptyString,
      answerKeyHeading: NonEmptyString,
      questionPrefix: NonEmptyString,
      /** Hint above the inline upside-down answers (only used without a separate answer key). */
      showAnswerHint: NonEmptyString.optional(),
      /** When set, puzzles in the book show this note instead of inline answers (see the Answer Key booklet). */
      separateAnswerKeyNote: NonEmptyString.optional(),
      /** Label in front of each answer in the Answer Key booklet (default: answerKeyHeading). */
      answerLabel: NonEmptyString.optional(),
    }).strict(),
    tileCaptions: TileCaptionsSchema.default({}),
    drawnLabels: z.object({ win: NonEmptyString, tsumo: NonEmptyString, ron: NonEmptyString, draw: NonEmptyString }).strict(),
    /** Default tenbou labels used when a `tenbou_diagram` has no `labelsKey`. */
    tenbouLabels: TenbouUiLabelsSchema.optional(),
    runningFooterLeft: z.string(),
    runningFooterRight: z.string(),
    /** Title / subtitle of the separate Answer Key booklet (`dist/answer-key-{lang}.pdf`). */
    answerKeyTitle: NonEmptyString.optional(),
    answerKeySubtitle: NonEmptyString.optional(),
  })
  .strict();
export type UiLocale = z.infer<typeof UiLocaleSchema>;

// ---------------------------------------------------------------------------
// compass.yaml (locale)
// ---------------------------------------------------------------------------

export const SeatInfoSchema = z
  .object({ name: NonEmptyString, role: NonEmptyString.optional(), positionHint: NonEmptyString })
  .strict();

const CompassCenterBase = {
  centerTitle: NonEmptyString,
  centerSubtitle: NonEmptyString,
  diceHint: NonEmptyString,
  startBadge: NonEmptyString,
  /** Optional text in the dashed discard guide strip outside each mat edge. */
  discardEdgeHint: NonEmptyString.optional(),
  /** Optional short center subtitle for the compact 1:1 3D-base cutout (replaces `centerSubtitle`). */
  cutoutSubtitle: NonEmptyString.optional(),
};

export const WindNamesSchema = z
  .object({ east: NonEmptyString, south: NonEmptyString, west: NonEmptyString, north: NonEmptyString.optional() })
  .strict();

export const CompassLocaleSchema = z
  .object({
    docTitle: NonEmptyString,
    docSubtitle: NonEmptyString,
    /** Optional short labels under the dealer-rotation tiles. */
    windNames: WindNamesSchema.optional(),
    /** Optional badge on the dealer tile in the rotation strip (e.g. "D" / "親"). */
    dealerBadge: NonEmptyString.optional(),
    fourPlayer: z
      .object({
        headerTitle: NonEmptyString,
        headerBadge: NonEmptyString,
        headerSubtitle: NonEmptyString,
        compass: z
          .object({
            ...CompassCenterBase,
            seats: z.object({ east: SeatInfoSchema, south: SeatInfoSchema, west: SeatInfoSchema, north: SeatInfoSchema }).strict(),
          })
          .strict(),
        setupStripTitle: NonEmptyString,
        setupSteps: z
          .array(z.object({ number: NonEmptyString, title: NonEmptyString, detail: NonEmptyString }).strict())
          .min(1, 'at least one setup step is required'),
        rotationTitle: NonEmptyString,
        rotationCaption: NonEmptyString,
      })
      .strict(),
    threePlayer: z
      .object({
        headerTitle: NonEmptyString,
        headerBadge: NonEmptyString,
        headerSubtitle: NonEmptyString,
        compass: z
          .object({
            ...CompassCenterBase,
            seats: z.object({ east: SeatInfoSchema, south: SeatInfoSchema, west: SeatInfoSchema }).strict(),
          })
          .strict(),
        remindersTitle: NonEmptyString,
        reminders: z
          .array(z.object({ badge: NonEmptyString, title: NonEmptyString, detail: NonEmptyString }).strict())
          .min(1, 'at least one reminder is required'),
        rotationTitle: NonEmptyString,
        rotationCaption: NonEmptyString,
      })
      .strict(),
  })
  .strict();
export type CompassLocale = z.infer<typeof CompassLocaleSchema>;

// ---------------------------------------------------------------------------
// yaku.yaml (locale)
// ---------------------------------------------------------------------------

export const YAKU_TIERS = ['starter', 'mid', 'big', 'yakuman'] as const;
export const YakuTierSchema = z.enum(YAKU_TIERS);
export type YakuTier = z.infer<typeof YakuTierSchema>;

export const YakuLocaleSchema = z
  .object({
    tierTitles: z.object({ starter: NonEmptyString, mid: NonEmptyString, big: NonEmptyString, yakuman: NonEmptyString }).strict(),
    /** Optional one-line intro under each tier title. */
    tierIntros: z.object({ starter: NonEmptyString, mid: NonEmptyString, big: NonEmptyString, yakuman: NonEmptyString }).partial().strict().optional(),
    badges: z
      .object({
        openOk: NonEmptyString,
        closedOnly: NonEmptyString,
        hanLabel: NonEmptyString,
        yakumanLabel: NonEmptyString,
        closedLabel: NonEmptyString,
        openLabel: NonEmptyString,
        riichiLabel: NonEmptyString.optional(),
        ippatsuLabel: NonEmptyString.optional(),
        seatWindLabel: NonEmptyString.optional(),
        roundWindLabel: NonEmptyString.optional(),
        doraLabel: NonEmptyString.optional(),
        uraDoraLabel: NonEmptyString.optional(),
        tipLabel: NonEmptyString.optional(),
      })
      .strict(),
    /** Labels referenced by `brackets[].labelKey` in `content/yaku-catalog.yaml`. */
    bracketLabels: z.record(z.string(), NonEmptyString).optional(),
    entries: z.record(z.string(), z.object({ name: NonEmptyString, summary: NonEmptyString, tip: NonEmptyString.optional() }).strict()),
  })
  .strict();
export type YakuLocale = z.infer<typeof YakuLocaleSchema>;

// ---------------------------------------------------------------------------
// cheat-sheet-yaku.yaml (locale)
// ---------------------------------------------------------------------------

export const CheatSheetLocaleSchema = z
  .object({
    docTitle: NonEmptyString,
    docSubtitle: NonEmptyString,
    editionBadge: NonEmptyString,
    quickStartTitle: NonEmptyString,
    kanjiDecoderTitle: NonEmptyString,
    kanjiManzuNote: NonEmptyString,
    kanjiHonorsNote: NonEmptyString,
    turnCallsTitle: NonEmptyString,
    turnCallsItems: z.array(NonEmptyString).min(1),
    doraCycleTitle: NonEmptyString,
    /** Labels for the Dora cycle SVG: `numbersTitle`, `windsTitle`, `dragonsTitle` + optional extras. */
    doraLabels: z.record(z.string(), NonEmptyString),
    tenbouTitle: NonEmptyString,
    yakuGuideTitle: NonEmptyString,
    yakuGuideIntro: NonEmptyString,
    scoringTitle: NonEmptyString,
    scoringIntro: NonEmptyString,
    fourPlayerTableTitle: NonEmptyString,
    fourPlayerHeaders: z.array(NonEmptyString).min(1),
    fourPlayerRows: z.array(z.array(z.string())).min(1),
    threePlayerTableTitle: NonEmptyString,
    threePlayerHeaders: z.array(NonEmptyString).min(1),
    threePlayerRows: z.array(z.array(z.string())).min(1),
    extraPayoutsTitle: NonEmptyString,
    extraPayoutsItems: z.array(NonEmptyString).min(1),
    footerNote: NonEmptyString.optional(),
    /** Optional Exact Fu Workshop section. */
    fuTitle: NonEmptyString.optional(),
    fuIntro: NonEmptyString.optional(),
    fuHeaders: z.array(z.string()).optional(),
    fuRows: z.array(z.array(z.string())).optional(),
    fuWorkedTitle: NonEmptyString.optional(),
    fuWorkedItems: z.array(z.string()).optional(),
    /** Optional Glossary section in the cheat sheet. */
    glossaryTitle: NonEmptyString.optional(),
    glossaryIntro: NonEmptyString.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    for (const [rowsKey, headersKey] of [['fourPlayerRows', 'fourPlayerHeaders'], ['threePlayerRows', 'threePlayerHeaders']] as const) {
      v[rowsKey].forEach((row, i) => {
        if (row.length !== v[headersKey].length) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [rowsKey, i], message: `row has ${row.length} cells, ${headersKey} has ${v[headersKey].length}` });
        }
      });
    }
    for (const k of ['numbersTitle', 'windsTitle', 'dragonsTitle']) {
      if (!v.doraLabels[k]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['doraLabels', k], message: `doraLabels.${k} is required` });
    }
    // Validate fuRows column counts match fuHeaders when both are present.
    if (v.fuHeaders && v.fuRows) {
      v.fuRows.forEach((row, i) => {
        if (row.length !== v.fuHeaders!.length) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['fuRows', i], message: `fuRows row ${i + 1} has ${row.length} cells, fuHeaders has ${v.fuHeaders!.length}` });
        }
      });
    }
  });
export type CheatSheetLocale = z.infer<typeof CheatSheetLocaleSchema>;

// ---------------------------------------------------------------------------
// glossary.yaml (locale)
// ---------------------------------------------------------------------------

export const GlossaryEntrySchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'ids must be lowercase kebab-case'),
    term: NonEmptyString,
    reading: NonEmptyString.optional(),
    shortMeaning: NonEmptyString,
    definition: NonEmptyString,
    introducedStep: z.number().int().min(0).max(12).optional(),
  })
  .strict();
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;

export const GlossaryLocaleSchema = z
  .object({
    /** Optional label in front of `introducedStep`, e.g. "Step {n}" (falls back to ui.stepLabel). */
    stepLabel: NonEmptyString.optional(),
    entries: z
      .array(GlossaryEntrySchema)
      .min(1)
      .superRefine((entries, ctx) => {
        const seen = new Set<string>();
        entries.forEach((e, i) => {
          if (seen.has(e.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'id'], message: `duplicate glossary id "${e.id}"` });
          seen.add(e.id);
        });
      }),
  })
  .strict();
export type GlossaryLocale = z.infer<typeof GlossaryLocaleSchema>;

// ---------------------------------------------------------------------------
// chXX.yaml (chapter locale)
// ---------------------------------------------------------------------------

export const ChapterLocaleValueSchema = z.union([
  z.string(),
  z.array(z.string()),
  z.array(z.array(z.string())),
  z.record(z.string(), z.string()),
]);
export type ChapterLocaleValue = z.infer<typeof ChapterLocaleValueSchema>;

export const ChapterLocaleSchema = z.record(z.string(), ChapterLocaleValueSchema);
export type ChapterLocale = z.infer<typeof ChapterLocaleSchema>;
