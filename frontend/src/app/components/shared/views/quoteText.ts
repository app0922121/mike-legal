// One normalizer for locating a citation quote in rendered document text
// (PDF text layer, DOCX DOM). It works one UTF-16 unit at a time and never
// turns one unit into two, so a position in the stripped text maps straight
// back to the original — the highlighters depend on that.
//
// Kept: letters and digits of every script. Chinese used to be dropped along
// with punctuation, which left a Chinese quote empty and never highlighted.
// Chinese PDFs also render radical code points ("⻓") for ordinary characters
// ("长"); those are mapped back, as the backend does when it extracts text.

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

// Radicals, compatibility ideographs and full-width ASCII forms.
const LOOKALIKE = /[⺀-⻿⼀-⿟豈-﫿！-～]/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** The comparable form of one UTF-16 unit, or "" when it does not count. */
export function quoteChar(unit: string): string {
    let ch = unit;
    if (LOOKALIKE.test(ch)) {
        const mapped = RADICAL_SUPPLEMENT[ch] ?? ch.normalize("NFKC");
        if (mapped.length === 1) ch = mapped;
    } else if (ch.charCodeAt(0) >= 0x80 && ch.charCodeAt(0) < 0x2000) {
        // é and e + combining accent compare equal, as they did when every
        // non-ASCII letter was dropped.
        ch = ch.normalize("NFD")[0];
    }
    const lower = ch.toLowerCase();
    if (lower.length === 1) ch = lower;
    return LETTER_OR_DIGIT.test(ch) ? ch : "";
}

export function stripForQuoteMatch(text: string): string {
    let out = "";
    for (let i = 0; i < text.length; i++) out += quoteChar(text[i]);
    return out;
}

/** The index in `text` of the `strippedPos`-th kept unit. */
export function strippedToOriginal(text: string, strippedPos: number): number {
    let count = 0;
    for (let i = 0; i < text.length; i++) {
        if (!quoteChar(text[i])) continue;
        if (count === strippedPos) return i;
        count++;
    }
    return text.length;
}
