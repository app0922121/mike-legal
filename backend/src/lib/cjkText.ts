// Chinese PDF text often comes out of the font with radical code points
// (U+2F00–U+2FDF Kangxi radicals, U+2E80–U+2EFF radicals supplement) or CJK
// compatibility ideographs in place of the ordinary character: "⻓期" where
// the page shows "长期". They look identical, so neither the reader nor the
// model notices, but a quote typed back with the ordinary character no longer
// matches the source text.

// Radicals supplement characters that stand for a whole character and have no
// NFKC mapping. Component-only forms (氵, 讠, …) are left alone.
const RADICAL_SUPPLEMENT: Record<string, string> = {
    "⺊": "卜", "⺌": "小", "⺗": "心", "⺠": "民", "⺩": "王",
    "⺪": "疋", "⺬": "示", "⺮": "竹", "⺶": "羊", "⺼": "月",
    "⻁": "虎", "⻄": "西", "⻅": "见", "⻆": "角", "⻉": "贝",
    "⻊": "足", "⻋": "车", "⻑": "長", "⻓": "长", "⻔": "门",
    "⻗": "雨", "⻘": "青", "⻚": "页", "⻛": "风", "⻜": "飞",
    "⻝": "食", "⻢": "马", "⻣": "骨", "⻤": "鬼", "⻥": "鱼",
    "⻦": "鸟", "⻨": "麦", "⻩": "黄", "⻬": "齐", "⻮": "齿",
    "⻰": "龙",
};

const CJK_LOOKALIKE = /[⺀-⻿⼀-⿟豈-﫿]/g;

/**
 * Replace radical and compatibility code points with the ordinary character.
 * Touches nothing else: Chinese punctuation, full-width digits and layout
 * survive, so the text can be shown and quoted as extracted.
 */
export function normalizeCjkGlyphs(text: string): string {
    if (!CJK_LOOKALIKE.test(text)) return text;
    CJK_LOOKALIKE.lastIndex = 0;
    return text.replace(
        CJK_LOOKALIKE,
        (ch) => RADICAL_SUPPLEMENT[ch] ?? ch.normalize("NFKC"),
    );
}

const MARKDOWN_MARKS = /[*_`#>|~]/g;
const PUNCTUATION = /[\p{P}\p{S}]/gu;

/**
 * A comparison key for quote matching: glyph-normalized, NFKC (full-width and
 * half-width forms agree), lower case, with whitespace and markdown marks
 * removed — PDF extraction breaks Chinese lines mid-sentence, and CJK text
 * has no spaces to keep. `loose` also drops punctuation.
 */
export function quoteMatchKey(text: string, loose = false): string {
    const key = normalizeCjkGlyphs(text)
        .normalize("NFKC")
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(MARKDOWN_MARKS, "");
    return loose ? key.replace(PUNCTUATION, "") : key;
}
