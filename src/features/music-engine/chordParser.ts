export type ChordQuality =
  | 'major'
  | 'minor'
  | 'dominant-seventh'
  | 'major-seventh'
  | 'minor-seventh'
  | 'diminished'
  | 'diminished-seventh'
  | 'half-diminished'
  | 'augmented'
  | 'suspended'
  | 'power'
  | 'other';

export type NoteLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface ParsedNote {
  letter: NoteLetter;
  accidental: '#' | 'b' | null;
  pitchClass: number;
}

export interface ParsedChord {
  raw: string;
  root: ParsedNote;
  pitchClass: number;
  quality: ChordQuality;
  suffix: string;
  extension: string | null;
  modifiers: string[];
  bass: ParsedNote | null;
}

export type CipherToken =
  | { type: 'text'; raw: string }
  | {
      type: 'chord';
      raw: string;
      chord: ParsedChord;
      notation: 'plain' | 'bracketed';
    };

const NATURAL_PITCH_CLASSES: Record<NoteLetter, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const NOTE_PATTERN = '([A-G])([#b]?)';
const MODIFIER_TOKEN_PATTERN =
  '(?:add(?:2|4|5|6|9|11|13)|no(?:3|5)|\\([^()]+\\)|[#b](?:5|9|11|13))';
const MODIFIER_PATTERN = `${MODIFIER_TOKEN_PATTERN}*`;
const MODIFIER_REGEX = new RegExp(MODIFIER_TOKEN_PATTERN, 'g');
const SUFFIX_PATTERN =
  '(?:(?:maj|min|dim|aug|sus(?:2|4)?|m|M|°|º|ø|\\+|-)?(?:2|4|5|6|7|9|11|13)?M?(?:sus(?:2|4)?)?)';
const CHORD_PATTERN = new RegExp(
  `^${NOTE_PATTERN}(${SUFFIX_PATTERN}${MODIFIER_PATTERN})(?:\\/([A-G][#b]?))?$`,
);
const CHORD_CANDIDATE_PATTERN = new RegExp(
  `^${NOTE_PATTERN}(${SUFFIX_PATTERN}${MODIFIER_PATTERN})(?:\\/([A-G][#b]?))?`,
);

const COMMON_PORTUGUESE_WORDS = new Set([
  'a', 'as', 'ao', 'aos', 'com', 'da', 'das', 'de', 'do', 'dos', 'e',
  'ela', 'ele', 'em', 'entre', 'eu', 'foi', 'ja', 'já', 'mas', 'me',
  'minha', 'na', 'nas', 'nem', 'no', 'nos', 'nossa', 'o', 'os', 'ou',
  'para', 'pela', 'pelo', 'por', 'pra', 'pro', 'que', 'se', 'sem', 'ser',
  'seu', 'sua', 'te', 'tu', 'um', 'uma', 'vai', 'vem', 'vou',
]);

export function parseNote(note: string): ParsedNote | null {
  const match = note.match(/^([A-Ga-g])([#b]?)$/);
  if (!match) return null;

  const [, letter, accidental] = match;
  const normalizedLetter = letter.toUpperCase() as NoteLetter;
  const naturalPitchClass = NATURAL_PITCH_CLASSES[normalizedLetter];
  const pitchClass = (naturalPitchClass + (accidental === '#' ? 1 : accidental === 'b' ? 11 : 0)) % 12;

  return {
    letter: normalizedLetter,
    accidental: accidental === '' ? null : accidental as '#' | 'b',
    pitchClass,
  };
}

function classifyQuality(suffix: string): ChordQuality {
  if (/^(?:dim|°|º)7/.test(suffix)) return 'diminished-seventh';
  if (/^(?:(?:m|min|-)7\(b5\)|(?:m|min|-)7b5|ø7)/.test(suffix)) return 'half-diminished';
  if (/^(?:(?:maj|M)(?:7|9|11|13)|7M)/.test(suffix)) return 'major-seventh';
  if (/^(?:m|min|-)(?:7|9|11|13)/.test(suffix)) return 'minor-seventh';
  if (/^7/.test(suffix)) return 'dominant-seventh';
  if (/^(?:9|11|13)/.test(suffix)) return 'dominant-seventh';
  if (/^(?:dim|°|º)/.test(suffix)) return 'diminished';
  if (/^(?:aug|\+)/.test(suffix)) return 'augmented';
  if (/sus(?:2|4)?/.test(suffix)) return 'suspended';
  if (/^(?:5)$/.test(suffix)) return 'power';
  if (/^(?:m|min|-)(?:$|6)/.test(suffix)) return 'minor';
  if (/^(?:maj|M)/.test(suffix)) return 'major';
  if (/^6/.test(suffix)) return 'major';
  if (/^(?:add|no|\(|[#b])/.test(suffix)) return 'major';
  if (suffix === '') return 'major';
  return 'other';
}

function extractExtension(suffix: string): string | null {
  const addedExtension = suffix.match(/add(?:2|4|5|6|9|11|13)/);
  if (addedExtension) return addedExtension[0].slice(3);

  const match = suffix.match(/(?:^|(?:maj|min|dim|aug|sus[24]?|m|M|°|º|ø|\+|-))(2|4|5|6|7|9|11|13)/);
  return match?.[1] ?? null;
}

function extractModifiers(suffix: string): string[] {
  return suffix.match(MODIFIER_REGEX) ?? [];
}

/**
 * Interpreta um acorde isolado sem normalizar sua grafia original.
 */
export function parseChord(input: string): ParsedChord | null {
  const match = input.match(CHORD_PATTERN);
  if (!match) return null;

  const [, rootLetter, rootAccidental, suffix, bassText] = match;
  const root = parseNote(`${rootLetter}${rootAccidental}`);
  const bass = bassText ? parseNote(bassText) : null;
  if (!root || (bassText && !bass)) return null;

  const quality = classifyQuality(suffix);
  return {
    raw: input,
    root,
    pitchClass: root.pitchClass,
    quality,
    suffix,
    extension: extractExtension(suffix),
    modifiers: extractModifiers(suffix),
    bass,
  };
}

function appendText(tokens: CipherToken[], raw: string): void {
  if (!raw) return;
  const previous = tokens[tokens.length - 1];
  if (previous?.type === 'text') {
    previous.raw += raw;
  } else {
    tokens.push({ type: 'text', raw });
  }
}

function isChordBoundary(char: string | undefined): boolean {
  return char === undefined || /[\s,[\](){|,;:!?.]/.test(char);
}

function isPlainChordLine(line: string): boolean {
  let index = 0;
  let foundChord = false;

  while (index < line.length) {
    const currentChar = line[index];
    if (/[\s|,;:!?()[\].{}-]/.test(currentChar)) {
      index += 1;
      continue;
    }

    const candidate = line.slice(index).match(CHORD_CANDIDATE_PATTERN);
    if (!candidate || !isChordBoundary(line[index + candidate[0].length])) {
      return false;
    }

    if (!parseChord(candidate[0])) return false;
    foundChord = true;
    index += candidate[0].length;
  }

  return foundChord;
}

function getSectionLabelRange(line: string): { start: number; end: number } | null {
  const indentation = line.match(/^\s*/)?.[0] ?? '';
  const start = indentation.length;
  if (line[start] !== '[') return null;

  const closingBracket = line.indexOf(']', start + 1);
  if (closingBracket === -1) return null;

  const bracketedContent = line.slice(start + 1, closingBracket);
  if (parseChord(bracketedContent)) return null;

  return { start, end: closingBracket + 1 };
}

function stripChordLineLabel(line: string): string {
  const labelRange = getSectionLabelRange(line);
  if (!labelRange) return line.trim();

  return `${line.slice(0, labelRange.start)}${line.slice(labelRange.end)}`.trim();
}

function getLineStartAt(content: string, index: number): number {
  const previousLineFeed = content.lastIndexOf('\n', index);
  const previousCarriageReturn = content.lastIndexOf('\r', index);
  return Math.max(previousLineFeed, previousCarriageReturn) + 1;
}

function getLineAt(content: string, index: number): string {
  const lineStart = getLineStartAt(content, index);
  const nextLineFeed = content.indexOf('\n', index);
  const nextCarriageReturn = content.indexOf('\r', index);
  const nextLineBreaks = [nextLineFeed, nextCarriageReturn].filter((position) => position !== -1);
  const lineEnd = nextLineBreaks.length > 0 ? Math.min(...nextLineBreaks) : content.length;

  return content.slice(lineStart, lineEnd);
}

/**
 * Separa acordes reconhecidos do texto sem descartar nem alterar caracteres.
 */
export function parseCipher(content: string): CipherToken[] {
  const tokens: CipherToken[] = [];
  let textStart = 0;
  let index = 0;

  while (index < content.length) {
    if (content[index] === '[') {
      const lineStart = getLineStartAt(content, index);
      const labelRange = getSectionLabelRange(getLineAt(content, index));
      if (labelRange && index === lineStart + labelRange.start) {
        const labelEnd = lineStart + labelRange.end;
        appendText(tokens, content.slice(textStart, labelEnd));
        index = labelEnd;
        textStart = labelEnd;
        continue;
      }

      const closingBracket = content.indexOf(']', index + 1);
      if (closingBracket !== -1) {
        const inner = content.slice(index + 1, closingBracket);
        const chord = parseChord(inner);
        if (chord) {
          appendText(tokens, content.slice(textStart, index));
          tokens.push({
            type: 'chord',
            raw: content.slice(index, closingBracket + 1),
            chord,
            notation: 'bracketed',
          });
          index = closingBracket + 1;
          textStart = index;
          continue;
        }
      }
    }

    const previousChar = index > 0 ? content[index - 1] : undefined;
    if (isChordBoundary(previousChar)) {
      const candidate = content.slice(index).match(CHORD_CANDIDATE_PATTERN);
      if (candidate && isChordBoundary(content[index + candidate[0].length])) {
        const word = candidate[0];
        const chord = parseChord(word);
        const lineIsChordNotation = isPlainChordLine(stripChordLineLabel(getLineAt(content, index)));
        if (chord && lineIsChordNotation) {
          appendText(tokens, content.slice(textStart, index));
          tokens.push({ type: 'chord', raw: word, chord, notation: 'plain' });
          index += word.length;
          textStart = index;
          continue;
        }
      }
    }

    index += 1;
  }

  appendText(tokens, content.slice(textStart));
  return tokens;
}

/**
 * Classifies a line using the same structured chord tokens as parseCipher.
 */
export function isChordLine(line: string): boolean {
  const cleanLine = stripChordLineLabel(line.trim());
  if (!cleanLine) return false;

  let chordCount = 0;
  let lyricCount = 0;

  for (const token of parseCipher(cleanLine)) {
    if (token.type === 'chord') {
      chordCount += 1;
      continue;
    }

    for (const textToken of token.raw.split(/\s+/).filter(Boolean)) {
      if (/^[|/%()\-+.:]+$/.test(textToken)) continue;
      if (COMMON_PORTUGUESE_WORDS.has(textToken.toLowerCase())) {
        lyricCount += 2;
      } else {
        lyricCount += 1;
      }
    }
  }

  return chordCount > 0 && chordCount > lyricCount;
}

/**
 * Remonta exatamente o texto representado pelos tokens de parseCipher.
 */
export function reconstructCipher(tokens: readonly CipherToken[]): string {
  return tokens.map((token) => token.raw).join('');
}
