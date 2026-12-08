import { describe, expect, it } from 'vitest';
import {
  calculateSemitoneDistance,
  isChordLine,
  isChordToken,
  transposeChordLine,
  transposeCipher,
  transposeNote,
  transposeSingleChord,
} from '../features/stage-mode/chordTransposer';

describe('chordTransposer', () => {
  describe('transposeNote', () => {
    it('transposes natural notes upwards and downwards', () => {
      expect(transposeNote('C', 2)).toBe('D');
      expect(transposeNote('D', -2)).toBe('C');
      expect(transposeNote('B', 1)).toBe('C');
      expect(transposeNote('C', -1)).toBe('B');
    });

    it('handles sharps and flats', () => {
      expect(transposeNote('F#', 2)).toBe('G#');
      expect(transposeNote('Bb', 2)).toBe('C');
      expect(transposeNote('Eb', 2)).toBe('F');
    });

    it('returns original note for invalid input', () => {
      expect(transposeNote('XYZ', 2)).toBe('XYZ');
    });

    it('transposes minor keys and resolves enharmonic notes through the parser', () => {
      expect(transposeNote('Am', 1)).toBe('A#m');
      expect(transposeNote('am', 1)).toBe('A#m');
      expect(transposeNote('Bb', 2)).toBe('C');
      expect(transposeNote('B#', 1)).toBe('C#');
    });
  });

  describe('transposeSingleChord', () => {
    it('transposes major and minor chords', () => {
      expect(transposeSingleChord('C', 1)).toBe('C#');
      expect(transposeSingleChord('Am', 2)).toBe('Bm');
      expect(transposeSingleChord('Em', -2)).toBe('Dm');
    });

    it('transposes inverted chords with slash bass', () => {
      expect(transposeSingleChord('D/F#', 2)).toBe('E/G#');
      expect(transposeSingleChord('G/B', -2)).toBe('F/A');
      expect(transposeSingleChord('C/E', 1)).toBe('C#/F');
    });

    it('preserves complex extensions and tensions', () => {
      expect(transposeSingleChord('G#m7(b5)', 1)).toBe('Am7(b5)');
      expect(transposeSingleChord('Bb7M', 2)).toBe('C7M');
      expect(transposeSingleChord('Asus4', 2)).toBe('Bsus4');
      expect(transposeSingleChord('C7(9)', 2)).toBe('D7(9)');
      expect(transposeSingleChord('Bdim', 1)).toBe('Cdim');
    });

    it('keeps parser and legacy chord spellings transposable', () => {
      expect(transposeSingleChord('C-', 2)).toBe('D-');
      expect(transposeSingleChord('Cadd9', 2)).toBe('Dadd9');
      expect(transposeSingleChord('C7#9', 2)).toBe('D7#9');
      expect(transposeSingleChord('C7(b9)', 2)).toBe('D7(b9)');
      expect(transposeSingleChord('C7b5', 1)).toBe('C#7b5');
      expect(transposeSingleChord('C/E', 2)).toBe('D/F#');
      expect(transposeSingleChord('Bb/D', 2)).toBe('C/E');
      expect(transposeSingleChord('invalid', 2)).toBe('invalid');
    });

    it('transposes augmented and altered chords in both directions without changing suffixes or basses', () => {
      expect(transposeSingleChord('Caug', 2)).toBe('Daug');
      expect(transposeSingleChord('Daug', -2)).toBe('Caug');
      expect(transposeSingleChord('C7b9', 2)).toBe('D7b9');
      expect(transposeSingleChord('D7b9', -2)).toBe('C7b9');
      expect(transposeSingleChord('C7#9/E', 2)).toBe('D7#9/F#');
      expect(transposeSingleChord('D7#9/F#', -2)).toBe('C7#9/E');
    });

    it('returns same chord when semitones is 0', () => {
      expect(transposeSingleChord('F#m7', 0)).toBe('F#m7');
    });
  });

  describe('isChordToken and isChordLine', () => {
    it('identifies valid chord tokens', () => {
      expect(isChordToken('C')).toBe(true);
      expect(isChordToken('C#m7')).toBe(true);
      expect(isChordToken('D/F#')).toBe(true);
      expect(isChordToken('Bb7M')).toBe(true);
      expect(isChordToken('Am7(b5)')).toBe(true);
      expect(isChordToken('C-')).toBe(true);
      expect(isChordToken('Cadd9')).toBe(true);
      expect(isChordToken('C7#9')).toBe(true);
    });

    it('rejects ordinary lyric words', () => {
      expect(isChordToken('amor')).toBe(false);
      expect(isChordToken('coração')).toBe(false);
      expect(isChordToken('vida')).toBe(false);
    });

    it('correctly classifies chord lines vs lyric lines', () => {
      expect(isChordLine('C       G/B      Am      F')).toBe(true);
      expect(isChordLine('| C | G | Am | F |')).toBe(true);
      expect(isChordLine('Era uma vez um lugar silencioso')).toBe(false);
      expect(isChordLine('A vida é bela e o amor não cansa')).toBe(false);
      expect(isChordLine('A E D')).toBe(true);
      expect(isChordLine('A vida é linda')).toBe(false);
      expect(isChordLine('E hoje eu canto')).toBe(false);
      expect(isChordLine('[Refrão]')).toBe(false);
      expect(isChordLine('[Intro] C G')).toBe(true);
    });
  });

  describe('transposeChordLine and space compensation', () => {
    it('transposes chords on a line and preserves subsequent columns', () => {
      // "C       G" -> C at index 0, G at index 8
      const originalLine = 'C       G';
      // Transpose +1 -> C becomes C# (1 char longer)
      // Spaces after C should reduce from 7 to 6 so G remains at index 8
      const transposed = transposeChordLine(originalLine, 1);
      expect(transposed).toBe('C#      G#');
      expect(transposed.indexOf('G#')).toBe(originalLine.indexOf('G'));
    });

    it('adds space when chord contracts to preserve column', () => {
      // "C#      G#" -> C# at 0, G# at 8
      const originalLine = 'C#      G#';
      // Transpose -1 -> C# becomes C (1 char shorter)
      // Spaces after C should expand from 6 to 7
      const transposed = transposeChordLine(originalLine, -1);
      expect(transposed).toBe('C       G');
      expect(transposed.indexOf('G')).toBe(originalLine.indexOf('G#'));
    });

    it('retains tabs and keeps chord columns when a tab stop permits it', () => {
      const originalLine = 'C\tG';
      const transposed = transposeChordLine(originalLine, 1);
      const getDisplayColumn = (text: string, index: number) => {
        let column = 0;
        for (const character of text.slice(0, index)) {
          column = character === '\t' ? column + (8 - (column % 8)) : column + 1;
        }
        return column;
      };

      expect(transposed).toBe('C#\tG#');
      expect(getDisplayColumn(transposed, transposed.indexOf('G#'))).toBe(
        getDisplayColumn(originalLine, originalLine.indexOf('G')),
      );
    });

    it('keeps a separating space when an expanded chord reaches the next chord column', () => {
      expect(transposeChordLine('A E D', 1)).toBe('A# F D#');
    });
  });

  describe('transposeCipher', () => {
    it('transposes full multi-line cipher without altering lyrics', () => {
      const input = [
        'C            G',
        'Hoje eu vou cantar',
        'Am           F',
        'Uma linda canção',
      ].join('\n');

      const expected = [
        'D            A',
        'Hoje eu vou cantar',
        'Bm           G',
        'Uma linda canção',
      ].join('\n');

      expect(transposeCipher(input, 2)).toBe(expected);
    });

    it('handles inline bracketed chords in lyrics', () => {
      const input = '[C]Hoje eu vou [G]cantar [Am]uma canção [F]linda';
      const expected = '[D]Hoje eu vou [A]cantar [Bm]uma canção [G]linda';
      expect(transposeCipher(input, 2)).toBe(expected);
    });

    it('transposes plain and bracketed chords alongside section labels', () => {
      expect(transposeCipher('[Intro] C G', 2)).toBe('[Intro] D A');
      expect(transposeCipher('\t[Intro] C G', 2)).toBe('\t[Intro] D A');
      expect(transposeCipher('[Intro] A E D', 1)).toBe('[Intro] A# F D#');
      expect(transposeCipher('[Intro] C [G]', 2)).toBe('[Intro] D [A]');
      expect(transposeCipher('[Intro] [C] [G]', 2)).toBe('[Intro] [D] [A]');
    });

    it('transposes chords after section labels identified by structure, not name', () => {
      const cases = [
        ['[Outro] C G', '[Outro] D A'],
        ['[Refrão] Am F C G', '[Refrão] Bm G D A'],
        ['[Verso] C G', '[Verso] D A'],
        ['[Ponte] D A', '[Ponte] E B'],
        ['[Solo] Em C', '[Solo] F#m D'],
        ['[Final] G C', '[Final] A D'],
        ['[Interlúdio] Am F', '[Interlúdio] Bm G'],
        ['[Pré-refrão] Dm G', '[Pré-refrão] Em A'],
        ['[Instrumental] C G', '[Instrumental] D A'],
      ];

      for (const [input, expected] of cases) {
        expect(transposeCipher(input, 2)).toBe(expected);
      }
    });

    it('preserves labels with bracketed chords, mixed notation and tab indentation', () => {
      expect(transposeCipher('[Outro] [C] [G]', 2)).toBe('[Outro] [D] [A]');
      expect(transposeCipher('[Outro] C [G]', 2)).toBe('[Outro] D [A]');
      expect(transposeCipher('[C] G', 2)).toBe('[D] A');
      expect(transposeCipher('\t[Instrumental] C G', 2)).toBe('\t[Instrumental] D A');
      expect(transposeCipher('[Outro]', 2)).toBe('[Outro]');
    });

    it('protects label contents containing isolated notes from tokenization and transposition', () => {
      const cases = [
        { input: '[Verso A] C G', label: '[Verso A]', expected: '[Verso A] D A' },
        { input: '[Verso E] Am F', label: '[Verso E]', expected: '[Verso E] Bm G' },
        { input: '[A E] C G', label: '[A E]', expected: '[A E] D A' },
        { input: '[Canto A] Dm G', label: '[Canto A]', expected: '[Canto A] Em A' },
        {
          input: '[Introdução em D] C G',
          label: '[Introdução em D]',
          expected: '[Introdução em D] D A',
        },
      ];

      for (const { input, label, expected } of cases) {
        const transposed = transposeCipher(input, 2);
        expect(transposed).toBe(expected);
        expect(transposed.slice(0, label.length)).toBe(label);
      }
    });

    it('preserves exact label-adjacent spaces and tabs', () => {
      const cases = [
        {
          input: '[Verso A] C G',
          prefix: '[Verso A] ',
          expected: '[Verso A] D A',
        },
        {
          input: '  [Verso A] C G',
          prefix: '  [Verso A] ',
          expected: '  [Verso A] D A',
        },
        {
          input: '[Verso A]   C G',
          prefix: '[Verso A]   ',
          expected: '[Verso A]   D A',
        },
        {
          input: '\t[Verso A]\tC G',
          prefix: '\t[Verso A]\t',
          expected: '\t[Verso A]\tD A',
        },
      ];

      for (const { input, prefix, expected } of cases) {
        const transposed = transposeCipher(input, 2);
        expect(transposed).toBe(expected);
        expect(transposed.slice(0, prefix.length)).toBe(prefix);
      }
    });

    it('keeps label-adjacent whitespace while chord widths grow or shrink', () => {
      const widerChord = transposeCipher('[Verso A]   C G', 1);
      expect(widerChord).toBe('[Verso A]   C# G#');
      expect(widerChord.slice(0, '[Verso A]   '.length)).toBe('[Verso A]   ');

      const narrowerChords = transposeCipher('[Verso A] C#      G#', -1);
      expect(narrowerChords).toBe('[Verso A] C       G');
      expect(narrowerChords.slice(0, '[Verso A] '.length)).toBe('[Verso A] ');
    });

    it('continues to treat bracketed chord spellings as chords, not section labels', () => {
      expect(transposeCipher('[C] [G]', 2)).toBe('[D] [A]');
      expect(transposeCipher('[Am] [F]', 2)).toBe('[Bm] [G]');
      expect(transposeCipher('[C7] G', 2)).toBe('[D7] A');
      expect(transposeCipher('[Intro]', 2)).toBe('[Intro]');
      expect(transposeCipher('[C] texto normal', 2)).toBe('[D] texto normal');
    });

    it('keeps section labels and lyric text intact while transposing inline chords', () => {
      const input = '[Verso] [C]Hoje [G]cantar';
      expect(transposeCipher(input, 2)).toBe('[Verso] [D]Hoje [A]cantar');
    });

    it('preserves LF and CRLF around structurally labelled chord rows', () => {
      const input = '[Outro] C G\r\n[Interlúdio] Am F\n\n[Verso] [C]Hoje [G]cantar';
      const expected = '[Outro] D A\r\n[Interlúdio] Bm G\n\n[Verso] [D]Hoje [A]cantar';

      expect(transposeCipher(input, 2)).toBe(expected);
    });

    it('preserves tabs, whitespace, punctuation and mixed line endings', () => {
      const input = 'C       G\r\nC\tG\n\n[C]Hoje,[G]canto!\nA vida é linda\r\nE hoje eu canto.';
      const expected = 'C#      G#\r\nC#\tG#\n\n[C#]Hoje,[G#]canto!\nA vida é linda\r\nE hoje eu canto.';

      expect(transposeCipher(input, 1)).toBe(expected);
    });

    it('preserves unknown text and punctuation between recognized chords', () => {
      const input = 'C ???  G';

      expect(transposeCipher(input, 1)).toBe('C# ??? G#');
    });

    it('does not transpose chord-like letters at the end of Portuguese lyrics', () => {
      const input = 'Eu canto A\nEu canto E\nCanto C';

      expect(transposeCipher(input, 2)).toBe(input);
    });

    it('always derives repeated transpositions from the unchanged original cipher', () => {
      const original = 'C       G\nA vida é linda';
      const plusTwo = transposeCipher(original, 2);

      expect(plusTwo).toBe('D       A\nA vida é linda');
      expect(transposeCipher(original, 4)).toBe('E       B\nA vida é linda');
      expect(transposeCipher(original, 0)).toBe(original);
      expect(original).toBe('C       G\nA vida é linda');
    });

    it('returns original text if semitones is 0', () => {
      const input = 'C   G\nLetra da música';
      expect(transposeCipher(input, 0)).toBe(input);
    });
  });

  describe('calculateSemitoneDistance', () => {
    it('calculates shortest distance between keys', () => {
      expect(calculateSemitoneDistance('C', 'D')).toBe(2);
      expect(calculateSemitoneDistance('C', 'E')).toBe(4);
      expect(calculateSemitoneDistance('G', 'E')).toBe(-3);
      expect(calculateSemitoneDistance('Am', 'Cm')).toBe(3);
      expect(calculateSemitoneDistance('Bb', 'A#')).toBe(0);
      expect(calculateSemitoneDistance('Am', 'Bbm')).toBe(1);
      expect(calculateSemitoneDistance('C', 'C')).toBe(0);
      expect(calculateSemitoneDistance(null, 'D')).toBe(0);
    });
  });
});
