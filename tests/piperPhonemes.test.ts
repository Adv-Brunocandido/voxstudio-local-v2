import { describe, expect, it } from 'vitest';
import {
  mapPhonemesToIds,
  normalizeBrowserPiperPhonemes,
  type PiperConfig,
} from '../src/core/piperBrowser';

const FABER_SUBSET_CONFIG: PiperConfig = {
  espeak: { voice: 'pt-br' },
  vowel_clusters: [
    ['a', 'ɪ'],
    ['a', 'ʊ'],
    ['e', 'ɪ'],
    ['o', 'ʊ'],
    ['ɔ', 'ɪ'],
  ],
  phoneme_id_map: {
    _: [0],
    '^': [1],
    $: [2],
    ' ': [3],
    a: [14],
    d: [17],
    e: [18],
    i: [21],
    k: [23],
    l: [24],
    o: [27],
    p: [28],
    r: [30],
    s: [31],
    t: [32],
    u: [33],
    x: [36],
    z: [38],
    æ: [39],
    ɐ: [50],
    ə: [59],
    ɛ: [61],
    ɡ: [66],
    ɪ: [74],
    ɾ: [92],
    ʃ: [96],
    ʊ: [100],
    ʒ: [108],
    ˈ: [120],
    ˌ: [121],
    eɪ: [164],
  },
};

describe('normalizeBrowserPiperPhonemes (PT-BR Faber R->L fix)', () => {
  it('converts legacy espeak-ng "trata" (r/æ) into exact trained Faber phonemes (ɾ/ɐ)', () => {
    const legacyWasm = ['t', 'r', 'ˈ', 'a', 't', 'æ'];
    const normalized = normalizeBrowserPiperPhonemes(legacyWasm, 'pt-br', FABER_SUBSET_CONFIG);
    expect(normalized).toEqual(['t', 'ɾ', 'ˈ', 'a', 't', 'ɐ']);

    const ids = mapPhonemesToIds(normalized, FABER_SUBSET_CONFIG.phoneme_id_map!);
    // Matches Python piper-tts exact output: [1, 0, 32, 0, 92, 0, 120, 0, 14, 0, 32, 0, 50, 0, 2]
    expect(ids).toEqual([1, 0, 32, 0, 92, 0, 120, 0, 14, 0, 32, 0, 50, 0, 2]);
  });

  it('drops epenthetic schwa after ɾ and merges diphthongs while preserving initial R/RR (x)', () => {
    // "artigo" in legacy WASM: ["ˌ","a","ɾ","ə","t","ʃ","ˈ","i","ɡ","ʊ"]
    const artigo = normalizeBrowserPiperPhonemes(
      ['ˌ', 'a', 'ɾ', 'ə', 't', 'ʃ', 'ˈ', 'i', 'ɡ', 'ʊ'],
      'pt-br',
      FABER_SUBSET_CONFIG
    );
    expect(artigo).toEqual(['ˌ', 'a', 'ɾ', 't', 'ʃ', 'ˈ', 'i', 'ɡ', 'ʊ']);

    // "direito" merges "e" + "ɪ" into "eɪ"
    const direito = normalizeBrowserPiperPhonemes(
      ['d', 'ʒ', 'ˌ', 'i', 'ɾ', 'ˈ', 'e', 'ɪ', 't', 'ʊ'],
      'pt-br',
      FABER_SUBSET_CONFIG
    );
    expect(direito).toEqual(['d', 'ʒ', 'ˌ', 'i', 'ɾ', 'ˈ', 'eɪ', 't', 'ʊ']);

    // "carro" keeps "x" untouched
    const carro = normalizeBrowserPiperPhonemes(['k', 'ˈ', 'a', 'x', 'ʊ'], 'pt-br', FABER_SUBSET_CONFIG);
    expect(carro).toEqual(['k', 'ˈ', 'a', 'x', 'ʊ']);
  });
});
