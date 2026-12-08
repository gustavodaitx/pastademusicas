import {
  isChordLine as isParsedChordLine,
  parseChord,
  parseCipher,
  parseNote,
  type CipherToken,
  type ParsedChord,
  type ParsedNote,
} from '../music-engine/chordParser';

const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/**
 * Normaliza e transpõe uma única nota musical por N semitons.
 */
export function transposeNote(note: string, semitones: number, preferFlat?: boolean): string {
  const normalized = note.trim();
  const isMinorKey = normalized.toLowerCase().endsWith('m');
  const noteText = isMinorKey ? normalized.slice(0, -1) : normalized;
  const parsedNote = parseNote(noteText);
  if (!parsedNote) return note;

  const targetIndex = (parsedNote.pitchClass + (semitones % 12) + 12) % 12;

  // Decide entre sustenido ou bemol
  const useFlat = preferFlat !== undefined
    ? preferFlat
    : parsedNote.accidental === 'b' || (semitones < 0 && targetIndex !== 6);

  const targetScale = useFlat ? FLAT_SCALE : SHARP_SCALE;
  return `${targetScale[targetIndex]}${isMinorKey ? 'm' : ''}`;
}

function noteText(note: ParsedNote): string {
  return `${note.letter}${note.accidental ?? ''}`;
}

function transposeParsedChord(chord: ParsedChord, semitones: number): string {
  if (semitones === 0) return chord.raw;

  const preferFlat = chord.root.accidental === 'b' || chord.bass?.accidental === 'b';
  const root = transposeNote(noteText(chord.root), semitones, preferFlat);
  const bass = chord.bass ? `/${transposeNote(noteText(chord.bass), semitones, preferFlat)}` : '';
  return `${root}${chord.suffix}${bass}`;
}

/**
 * Transpõe um acorde isolado (ex: "C#m7/G#" com semitones=2 -> "D#m7/A#" ou "Ebm7/Bb").
 */
export function transposeSingleChord(chord: string, semitones: number): string {
  if (semitones === 0) return chord;
  const parsedChord = parseChord(chord);
  return parsedChord ? transposeParsedChord(parsedChord, semitones) : chord;
}

/**
 * Verifica se um token de texto é um acorde válido.
 */
export function isChordToken(token: string): boolean {
  let clean = token.trim();
  // Se estiver envolvido por parênteses externos ou colchetes: (Am7) ou [Am7]
  if ((clean.startsWith('(') && clean.endsWith(')')) || (clean.startsWith('[') && clean.endsWith(']'))) {
    clean = clean.slice(1, -1).trim();
  }
  // Remove pontuação terminal solta como vírgula, dois-pontos ou barra de compasso
  clean = clean.replace(/^[|]+|[|:,]+$/g, '').trim();
  if (!clean) return false;
  return parseChord(clean) !== null;
}

/**
 * Analisa se uma linha de texto é predominantemente uma linha de acordes.
 */
export function isChordLine(line: string): boolean {
  return isParsedChordLine(line);
}

/**
 * Advances a display column using the conventional eight-column tab stop.
 */
function advanceDisplayColumn(startColumn: number, text: string): number {
  let column = startColumn;
  for (const character of text) {
    column = character === '\t' ? column + (8 - (column % 8)) : column + 1;
  }
  return column;
}

function alignChordGap(gap: string, outputColumn: number, targetColumn: number): string {
  const trailingSpaces = gap.match(/ *$/)?.[0] ?? '';
  const fixedPart = gap.slice(0, gap.length - trailingSpaces.length);
  const fixedColumn = advanceDisplayColumn(outputColumn, fixedPart);
  let padding = targetColumn - fixedColumn;

  if (padding < 0) return gap;
  if (padding === 0 && /^ +$/.test(gap)) padding = 1;
  return `${fixedPart}${' '.repeat(padding)}`;
}

function transposeTokensWithAlignment(tokens: readonly CipherToken[], semitones: number): string {
  const originalColumns: number[] = [];
  let sourceColumn = 0;
  for (const token of tokens) {
    originalColumns.push(sourceColumn);
    sourceColumn = advanceDisplayColumn(sourceColumn, token.raw);
  }

  let result = '';
  let outputColumn = 0;
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index];
    if (token.type === 'text') {
      result += token.raw;
      outputColumn = advanceDisplayColumn(outputColumn, token.raw);
      index += 1;
      continue;
    }

    const transposed = transposeParsedChord(token.chord, semitones);
    const rendered = token.notation === 'bracketed' ? `[${transposed}]` : transposed;
    result += rendered;
    outputColumn = advanceDisplayColumn(outputColumn, rendered);

    let nextChordIndex = index + 1;
    while (nextChordIndex < tokens.length && tokens[nextChordIndex].type !== 'chord') {
      nextChordIndex += 1;
    }

    if (nextChordIndex < tokens.length) {
      const gap = tokens
        .slice(index + 1, nextChordIndex)
        .map((gapToken) => gapToken.raw)
        .join('');
      const alignedGap = alignChordGap(gap, outputColumn, originalColumns[nextChordIndex]);
      result += alignedGap;
      outputColumn = advanceDisplayColumn(outputColumn, alignedGap);
      index = nextChordIndex;
    } else {
      index += 1;
    }
  }

  return result;
}

/**
 * Transposes only recognized chords. Between chords, only trailing ASCII spaces
 * may change to retain the next chord's original display column. Tabs,
 * punctuation and line endings are never rewritten. At least one separator is
 * kept when alignment would otherwise join adjacent chord tokens; if the target
 * column is unreachable, the original gap is retained.
 */
export function transposeChordLine(line: string, semitones: number): string {
  if (semitones === 0) return line;
  return transposeTokensWithAlignment(parseCipher(line), semitones);
}

function transposeInlineBrackets(tokens: readonly CipherToken[], semitones: number): string {
  return tokens
    .map((token) => {
      if (token.type !== 'chord' || token.notation !== 'bracketed') return token.raw;
      return `[${transposeParsedChord(token.chord, semitones)}]`;
    })
    .join('');
}

function transposeLine(line: string, semitones: number): string {
  const tokens = parseCipher(line);
  if (isParsedChordLine(line)) return transposeTokensWithAlignment(tokens, semitones);
  if (tokens.some((token) => token.type === 'chord' && token.notation === 'bracketed')) {
    return transposeInlineBrackets(tokens, semitones);
  }
  return line;
}

/**
 * Transposes recognized chords while preserving original line-ending sequences.
 */
export function transposeCipher(cipherContent: string, semitones: number): string {
  if (!cipherContent || semitones === 0) return cipherContent;

  let result = '';
  let lineStart = 0;
  let index = 0;

  while (index < cipherContent.length) {
    const character = cipherContent[index];
    if (character !== '\r' && character !== '\n') {
      index += 1;
      continue;
    }

    result += transposeLine(cipherContent.slice(lineStart, index), semitones);
    if (character === '\r' && cipherContent[index + 1] === '\n') {
      result += '\r\n';
      index += 2;
    } else {
      result += character;
      index += 1;
    }
    lineStart = index;
  }

  return result + transposeLine(cipherContent.slice(lineStart), semitones);
}

/**
 * Calcula a distância em semitons de uma tonalidade para outra.
 * Ex: fromKey="C", toKey="D" -> +2
 * Ex: fromKey="G", toKey="E" -> -3 (ou +9)
 */
export function calculateSemitoneDistance(fromKey: string | null, toKey: string | null): number {
  if (!fromKey || !toKey) return 0;

  const fromNote = parseNote(fromKey.trim().replace(/m$/i, ''));
  const toNote = parseNote(toKey.trim().replace(/m$/i, ''));
  if (!fromNote || !toNote) return 0;

  let delta = (toNote.pitchClass - fromNote.pitchClass) % 12;
  // Normaliza para o caminho mais curto (-5..+6)
  if (delta > 6) delta -= 12;
  if (delta < -6) delta += 12;

  return delta;
}
