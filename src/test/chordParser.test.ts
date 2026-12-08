import { describe, expect, it } from 'vitest';
import {
  isChordLine,
  parseChord,
  parseCipher,
  reconstructCipher,
} from '../features/music-engine/chordParser';

describe('chordParser', () => {
  describe('parseChord', () => {
    it('parses major and minor chords with the correct natural pitch class', () => {
      expect(parseChord('C')).toMatchObject({
        pitchClass: 0,
        quality: 'major',
        root: { letter: 'C', accidental: null, pitchClass: 0 },
      });
      expect(parseChord('Am')).toMatchObject({
        pitchClass: 9,
        quality: 'minor',
        root: { letter: 'A', accidental: null, pitchClass: 9 },
      });
      expect(parseChord('Em')).toMatchObject({
        pitchClass: 4,
        quality: 'minor',
      });
      expect(parseChord('C-')).toMatchObject({
        pitchClass: 0,
        quality: 'minor',
      });
      expect(parseChord('C-7')?.quality).toBe('minor-seventh');
    });

    it('parses sharps and flats for roots and bass notes', () => {
      expect(parseChord('C#')).toMatchObject({
        root: { letter: 'C', accidental: '#', pitchClass: 1 },
        pitchClass: 1,
      });
      expect(parseChord('Bb')).toMatchObject({
        root: { letter: 'B', accidental: 'b', pitchClass: 10 },
        pitchClass: 10,
      });
      expect(parseChord('F#m/Gb')).toMatchObject({
        root: { letter: 'F', accidental: '#', pitchClass: 6 },
        bass: { letter: 'G', accidental: 'b', pitchClass: 6 },
      });
    });

    it('distinguishes dominant, major, minor and diminished sevenths', () => {
      expect(parseChord('C7')?.quality).toBe('dominant-seventh');
      expect(parseChord('Cmaj7')?.quality).toBe('major-seventh');
      expect(parseChord('C7M')?.quality).toBe('major-seventh');
      expect(parseChord('Cm7')?.quality).toBe('minor-seventh');
      expect(parseChord('Cdim7')?.quality).toBe('diminished-seventh');
      expect(parseChord('Cm7(b5)')?.quality).toBe('half-diminished');
      expect(parseChord('C9')?.quality).toBe('dominant-seventh');
      expect(parseChord('Cmaj9')?.quality).toBe('major-seventh');
      expect(parseChord('Cm9')?.quality).toBe('minor-seventh');
    });

    it('parses inversions, extensions and modifiers without changing their spelling', () => {
      expect(parseChord('D/F#')).toMatchObject({
        raw: 'D/F#',
        root: { letter: 'D', pitchClass: 2 },
        bass: { letter: 'F', accidental: '#', pitchClass: 6 },
      });
      expect(parseChord('C/E')).toMatchObject({
        raw: 'C/E',
        root: { letter: 'C', pitchClass: 0 },
        bass: { letter: 'E', accidental: null, pitchClass: 4 },
      });
      expect(parseChord('C5')?.quality).toBe('power');
      expect(parseChord('C7(9)')).toMatchObject({
        extension: '7',
        modifiers: ['(9)'],
      });
      expect(parseChord('C7(b9)')?.modifiers).toEqual(['(b9)']);
      expect(parseChord('C7#9')?.modifiers).toEqual(['#9']);
      expect(parseChord('C7#5')?.modifiers).toEqual(['#5']);
      expect(parseChord('C7b5')?.modifiers).toEqual(['b5']);
      expect(parseChord('C7b9')?.modifiers).toEqual(['b9']);
      expect(parseChord('Cadd9')).toMatchObject({
        extension: '9',
        modifiers: ['add9'],
      });
      expect(parseChord('Asus4')?.quality).toBe('suspended');
      expect(parseChord('Caug')?.quality).toBe('augmented');
    });

    it('rejects malformed or incomplete chord spellings', () => {
      for (const input of ['H', 'C##', 'C7/', 'Cmajfoo', 'Cdim99', 'Am)', '']) {
        expect(parseChord(input)).toBeNull();
      }
    });
  });

  describe('parseCipher and reconstructCipher', () => {
    it('preserves common Portuguese words as text', () => {
      const input = 'a vida e o amor, hoje em casa';
      expect(parseCipher(input)).toEqual([{ type: 'text', raw: input }]);
    });

    it('does not mistake the Portuguese words A and E for chords in lyrics', () => {
      const input = 'A vida é linda\nE hoje eu canto';
      const tokens = parseCipher(input);

      expect(tokens.filter((token) => token.type === 'chord')).toEqual([]);
      expect(reconstructCipher(tokens)).toBe(input);
    });

    it('recognizes isolated A and E as major chords', () => {
      const tokens = parseCipher('A\nE');
      const chords = tokens.filter((token) => token.type === 'chord');

      expect(chords).toHaveLength(2);
      expect(chords.map((token) => token.type === 'chord' ? token.chord : null)).toMatchObject([
        { raw: 'A', quality: 'major', pitchClass: 9 },
        { raw: 'E', quality: 'major', pitchClass: 4 },
      ]);
      expect(reconstructCipher(tokens)).toBe('A\nE');
    });

    it('classifies A, E and D as a chord line, not as lyric words', () => {
      expect(isChordLine('A E D')).toBe(true);
      expect(isChordLine('A')).toBe(true);
      expect(isChordLine('E')).toBe(true);
      expect(isChordLine('C')).toBe(true);
      expect(isChordLine('A vida é linda')).toBe(false);
      expect(isChordLine('E hoje eu canto')).toBe(false);
    });

    it('does not classify Portuguese phrases ending in A, E or C as chord lines', () => {
      for (const phrase of ['Eu canto A', 'Eu canto E', 'Canto C']) {
        expect(isChordLine(phrase)).toBe(false);
        expect(parseCipher(phrase)).toEqual([{ type: 'text', raw: phrase }]);
      }
    });

    it('recognizes A, E and D in a chord sequence', () => {
      const input = 'A E D';
      const chords = parseCipher(input).filter((token) => token.type === 'chord');

      expect(chords.map((token) => token.type === 'chord' ? token.chord.root.letter : '')).toEqual([
        'A',
        'E',
        'D',
      ]);
      expect(reconstructCipher(parseCipher(input))).toBe(input);
    });

    it('recognizes chord labels with plain, bracketed and mixed chord notation', () => {
      const inputs = ['[Intro] C G', '\t[Intro] C G', '[Intro] A E D', '[Intro] C [G]'];
      for (const input of inputs) {
        expect(isChordLine(input)).toBe(true);
        expect(parseCipher(input).filter((token) => token.type === 'chord')).toHaveLength(
          input === '[Intro] A E D' ? 3 : 2,
        );
        expect(reconstructCipher(parseCipher(input))).toBe(input);
      }
    });

    it('identifies section labels structurally without confusing bracketed chords', () => {
      for (const input of [
        '[Outro] C G',
        '[Interlúdio] Am F',
        '[Pré-refrão] Dm G',
        '[Instrumental] C G',
      ]) {
        expect(isChordLine(input)).toBe(true);
        expect(reconstructCipher(parseCipher(input))).toBe(input);
      }

      expect(isChordLine('[Outro]')).toBe(false);
      expect(isChordLine('[C] [G]')).toBe(true);
      expect(reconstructCipher(parseCipher('[C] [G]'))).toBe('[C] [G]');
    });

    it('keeps the complete section label opaque when it contains chord-like notes', () => {
      const cases = [
        { input: '[Verso A] C G', label: '[Verso A] ', chords: ['C', 'G'] },
        { input: '[Verso E] Am F', label: '[Verso E] ', chords: ['Am', 'F'] },
        { input: '[A E] C G', label: '[A E] ', chords: ['C', 'G'] },
        { input: '[Canto A] Dm G', label: '[Canto A] ', chords: ['Dm', 'G'] },
        { input: '[Introdução em D] C G', label: '[Introdução em D] ', chords: ['C', 'G'] },
      ];

      for (const { input, label, chords: expectedChords } of cases) {
        const tokens = parseCipher(input);
        expect(tokens[0]).toEqual({ type: 'text', raw: label });
        expect(tokens.filter((token) => token.type === 'chord').map((token) =>
          token.type === 'chord' ? token.chord.raw : '',
        )).toEqual(expectedChords);
        expect(reconstructCipher(tokens)).toBe(input);
      }

      const indented = '\t[Verso A]\tC G';
      expect(parseCipher(indented)[0]).toEqual({ type: 'text', raw: '\t[Verso A]\t' });
      expect(reconstructCipher(parseCipher(indented))).toBe(indented);
    });

    it('keeps inline chord-and-lyric lines distinct from chord rows', () => {
      const input = '[C]Hoje [G]cantar';

      expect(isChordLine(input)).toBe(false);
      expect(parseCipher(input).filter((token) => token.type === 'chord')).toHaveLength(2);
      expect(reconstructCipher(parseCipher(input))).toBe(input);
    });

    it('recognizes inline and standalone chord notation', () => {
      const input = '[C]Hoje [G]cantar\nAm   F';
      const tokens = parseCipher(input);
      expect(tokens.filter((token) => token.type === 'chord')).toHaveLength(4);
      expect(tokens.filter((token) => token.type === 'chord').map((token) =>
        token.type === 'chord' ? token.chord.raw : '',
      )).toEqual(['C', 'G', 'Am', 'F']);
      expect(reconstructCipher(tokens)).toBe(input);
    });

    it('preserves tabs, consecutive spaces, CRLF, LF and empty lines', () => {
      const input = '\t[C]   Hoje\r\n\r\nAm\t\tF\n\n';
      const tokens = parseCipher(input);

      expect(reconstructCipher(tokens)).toBe(input);
      expect(tokens.map((token) => token.raw).join('')).toBe(input);
      expect(input.match(/\r\n/g)).toHaveLength(2);
      expect(input.match(/\n/g)).toHaveLength(4);
    });

    it('preserves unknown tokens and malformed bracketed chords verbatim', () => {
      const input = '?? [H]texto Cmajfoo [C##]';
      const tokens = parseCipher(input);

      expect(tokens.filter((token) => token.type === 'chord').map((token) =>
        token.type === 'chord' ? token.raw : '',
      )).toEqual([]);
      expect(reconstructCipher(tokens)).toBe(input);
      expect(tokens).toEqual([{ type: 'text', raw: input }]);
    });

    it('handles empty content', () => {
      expect(parseCipher('')).toEqual([]);
      expect(reconstructCipher(parseCipher(''))).toBe('');
    });

    it('reconstructs the complete original cipher exactly', () => {
      const input = '[C]Hoje\t\t[G]cantar\r\nAm   F\n\nTexto desconhecido: {x}';
      expect(reconstructCipher(parseCipher(input))).toBe(input);
    });
  });
});
