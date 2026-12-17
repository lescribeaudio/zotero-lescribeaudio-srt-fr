"use strict";

/**
 * Pure, zero-dependency SRT / VTT / TXT cleaner, French typography normalizer,
 * and IRaMuTeQ / Atlas.ti / NVivo note formatter for Zotero 7.
 *
 * Compatible with both Zotero 7 Gecko subscript loader (`globalThis.LeScribeZoteroCleaner`)
 * and Node.js (`module.exports`).
 */
(function (root) {
  const NNBSP = "\u202F";
  const NBSP = "\u00A0";

  const SUPPORTED_EXT_RE = /\.(srt|vtt|txt)$/i;
  const TIMECODE_LINE_RE =
    /(\d{1,2}:\d{2}:\d{2}|\d{1,2}:\d{2})[.,]\d{1,3}\s*-->\s*(?:\d{1,2}:\d{2}:\d{2}|\d{1,2}:\d{2})[.,]\d{1,3}/;
  const LEADING_TC_RE = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s+(.*)$/;
  const VTT_VOICE_RE = /^<v(?:\.[^>\s]+)*\s+([^>]+)>(.*?)(?:<\/v>)?$/i;
  const COLON_SPEAKER_RE =
    /^([A-ZÀ-ÖØ-Ý0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9\s.'_()\-]{1,42})\s*:\s+(.+)$/;

  function isSupportedTranscriptFilename(filename) {
    return SUPPORTED_EXT_RE.test(String(filename || "").trim());
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toSlug(label, fallback) {
    const cleaned = String(label || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return cleaned || fallback || "entretien";
  }

  /**
   * Applies French typographic non-breaking spaces while protecting URLs (https://...)
   * and numeric ratios / times (14:30, 00:12:45).
   */
  function applyFrenchTypography(text) {
    const src = String(text || "");
    if (!src) return "";

    const protectedTokens = [];
    const masked = src.replace(
      /(?:https?:\/\/[^\s<>]+|\b\d{1,2}:\d{2}(?::\d{2})?\b)/gi,
      (match) => {
        const key = `__LSA_PROT_${protectedTokens.length}__`;
        protectedTokens.push(match);
        return key;
      }
    );

    const formatted = masked
      .replace(/\s*([;?!%])(?=\s|$|[)\]"».,])/g, NNBSP + "$1")
      .replace(/\s*:(?=\s|$)/g, NBSP + ":")
      .replace(/«\s*/g, "«" + NBSP)
      .replace(/\s*»/g, NBSP + "»")
      .replace(/(\d)\s+€/g, "$1" + NBSP + "€");

    return formatted.replace(/__LSA_PROT_(\d+)__/g, (_, idx) => protectedTokens[Number(idx)] || "");
  }

  /**
   * Removes inline SRT/WebVTT styling tags (<c>, <00:00:01.000>, <i>, <b>, <u>, <font>, {\an8})
   * without stripping arbitrary text tokens, then collapses ASCII spaces/tabs.
   */
  function stripInlineCueMarkup(text) {
    return String(text || "")
      .replace(/\{\\[^}]*\}/g, "")
      .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, "")
      .replace(/<\/?(?:i|b|u|c|v|ruby|rt|lang|font|span)(?:[.\s][^>]*)?>/gi, "")
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  /**
   * Deduplicates rolling caption fragments (YouTube / Teams auto-captions) where a cue
   * repeats the trailing words of the previous text.
   */
  function appendWithoutRollingDuplicate(prevText, nextText) {
    const prev = String(prevText || "").trim();
    const next = String(nextText || "").trim();
    if (!prev) return next;
    if (!next) return prev;

    const prevNorm = prev.toLowerCase();
    const nextNorm = next.toLowerCase();
    if (prevNorm === nextNorm || prevNorm.endsWith(nextNorm)) {
      return prev;
    }
    if (nextNorm.startsWith(prevNorm)) {
      return next;
    }

    const prevWords = prev.split(/\s+/);
    const nextWords = next.split(/\s+/);
    const maxOverlap = Math.min(prevWords.length, nextWords.length, 16);
    for (let k = maxOverlap; k >= 2; k--) {
      const tail = prevWords.slice(-k).join(" ").toLowerCase();
      const head = nextWords.slice(0, k).join(" ").toLowerCase();
      if (tail === head) {
        const remainder = nextWords.slice(k).join(" ");
        return remainder ? `${prev} ${remainder}` : prev;
      }
    }
    return `${prev} ${next}`;
  }

  function normalizeTimecode(tc) {
    const raw = String(tc || "00:00:00").trim();
    const parts = raw.split(":");
    if (parts.length === 2) {
      return `00:${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
    }
    if (parts.length === 3) {
      return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}:${parts[2].padStart(2, "0")}`;
    }
    return "00:00:00";
  }

  /**
   * Parses raw .srt, .vtt, or .txt transcript content into merged speaker turns.
   */
  function parseTranscript(raw, options) {
    const opts = options || {};
    const deduplicateRolling = opts.deduplicateRolling !== false;
    const defaultSpeaker = String(opts.defaultSpeaker || "Intervenant").trim() || "Intervenant";
    const lines = String(raw || "")
      .replace(/^\uFEFF/, "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n");

    const turns = [];
    let currentTc = "00:00:00";
    let inNoteBlock = false;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        inNoteBlock = false;
        continue;
      }
      if (/^NOTE\b/i.test(trimmed)) {
        inNoteBlock = true;
        continue;
      }
      if (inNoteBlock) continue;
      if (/^(?:WEBVTT|STYLE\b|REGION\b|Kind:|Language:)/i.test(trimmed)) continue;
      if (/^\d+$/.test(trimmed) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(trimmed)) continue;

      const tcMatch = trimmed.match(TIMECODE_LINE_RE);
      if (tcMatch) {
        currentTc = normalizeTimecode(tcMatch[1]);
        continue;
      }

      let lineBody = trimmed;
      const leadTc = lineBody.match(LEADING_TC_RE);
      if (leadTc) {
        currentTc = normalizeTimecode(leadTc[1]);
        lineBody = leadTc[2].trim();
      }

      let speaker = defaultSpeaker;
      let explicitSpeaker = false;
      const vttVoice = lineBody.match(VTT_VOICE_RE);
      if (vttVoice) {
        speaker = vttVoice[1].trim();
        lineBody = vttVoice[2].trim();
        explicitSpeaker = true;
      } else {
        const cleanedForSpeaker = stripInlineCueMarkup(lineBody);
        const colonMatch = cleanedForSpeaker.match(COLON_SPEAKER_RE);
        if (colonMatch && !/^https?$/i.test(colonMatch[1])) {
          speaker = colonMatch[1].trim();
          lineBody = colonMatch[2].trim();
          explicitSpeaker = true;
        }
      }

      const cleanBody = stripInlineCueMarkup(lineBody);
      if (!cleanBody) continue;

      const prev = turns[turns.length - 1];
      if (!explicitSpeaker && prev) {
        prev.text = deduplicateRolling
          ? appendWithoutRollingDuplicate(prev.text, cleanBody)
          : `${prev.text} ${cleanBody}`.replace(/\s+/g, " ").trim();
      } else if (prev && prev.speaker.toLowerCase() === speaker.toLowerCase()) {
        prev.text = deduplicateRolling
          ? appendWithoutRollingDuplicate(prev.text, cleanBody)
          : `${prev.text} ${cleanBody}`.replace(/\s+/g, " ").trim();
      } else {
        turns.push({ speaker, tc: currentTc, text: cleanBody });
      }
    }

    return turns.map((t) => ({
      speaker: t.speaker,
      tc: t.tc,
      text: opts.frenchTypography === false ? t.text : applyFrenchTypography(t.text),
    }));
  }

  /**
   * Formats turns as a clean Zotero Child Note HTML (French typography, timecodes,
   * speaker tags ready for Atlas.ti / NVivo qualitative coding).
   */
  function formatAsCaqdasHtmlNote(raw, options) {
    const opts = options || {};
    const title = String(opts.title || "Transcription nettoyée").trim();
    const keepTimecodes = opts.keepTimecodes !== false;
    const turns = parseTranscript(raw, opts);
    if (!turns.length) {
      return { html: "", turns: [] };
    }

    const speakers = Array.from(new Set(turns.map((t) => t.speaker)));
    const paragraphs = turns.map((t) => {
      const tcPrefix = keepTimecodes ? `<code>[${escapeHtml(t.tc)}]</code> ` : "";
      return `<p>${tcPrefix}<strong>${escapeHtml(t.speaker)}&nbsp;:</strong> ${escapeHtml(t.text)}</p>`;
    });

    const html = [
      `<div data-schema-version="9" class="lescribeaudio-zotero-note">`,
      `  <h2>${escapeHtml(title)}</h2>`,
      `  <p><em>${turns.length} prise(s) de parole &bull; ${speakers.length} intervenant(s) &bull; Typographie française appliquée (prêt pour Atlas.ti / NVivo)</em></p>`,
      ...paragraphs.map((p) => `  ${p}`),
      `</div>`,
    ].join("\n");

    return { html, turns, speakers };
  }

  /**
   * Formats turns as an IRaMuTeQ / Alceste / TXM UTF-8 starred corpus (plain text),
   * stripping all literal '*' characters inside dialogue text.
   */
  function formatAsIramuteqCorpus(raw, options) {
    const opts = options || {};
    const corpusId = toSlug(opts.corpusId || opts.title || "entretien_01", "entretien_01");
    const extraVars = opts.variables && typeof opts.variables === "object" ? opts.variables : {};
    const splitBySpeaker = Boolean(opts.splitBySpeaker);
    const turns = parseTranscript(raw, opts);
    if (!turns.length) {
      return { text: "", turns: [] };
    }

    const extraVarTokens = Object.entries(extraVars)
      .filter(([k, v]) => String(k || "").trim() && String(v || "").trim())
      .map(([k, v]) => `*${toSlug(k, "var")}_${toSlug(v, "val")}`);
    const baseHeader = [`****`, `*entretien_${corpusId}`, ...extraVarTokens].join(" ");

    const out = [];
    if (splitBySpeaker) {
      for (const t of turns) {
        const loc = toSlug(t.speaker, "locuteur");
        const safeText = t.text.replace(/\*/g, " ").replace(/[ \t]+/g, " ").trim();
        if (!safeText) continue;
        out.push(`${baseHeader} *locuteur_${loc}`);
        out.push(safeText);
        out.push("");
      }
    } else {
      out.push(baseHeader);
      for (const t of turns) {
        const loc = toSlug(t.speaker, "locuteur");
        const safeText = t.text.replace(/\*/g, " ").replace(/[ \t]+/g, " ").trim();
        if (!safeText) continue;
        out.push(`-*loc_${loc}`);
        out.push(safeText);
      }
    }

    return {
      text: out.join("\n").trim() + "\n",
      turns,
      corpusId,
    };
  }

  /**
   * Wraps the IRaMuTeQ corpus cleanly inside a Zotero Child Note HTML block.
   */
  function formatAsIramuteqHtmlNote(raw, options) {
    const opts = options || {};
    const title = String(opts.title || "Corpus IRaMuTeQ").trim();
    const res = formatAsIramuteqCorpus(raw, opts);
    if (!res.text) {
      return { html: "", text: "", turns: [] };
    }

    const html = [
      `<div data-schema-version="9" class="lescribeaudio-iramuteq-note">`,
      `  <h2>Corpus IRaMuTeQ — ${escapeHtml(title)}</h2>`,
      `  <p><em>UTF-8 sans astérisque parasite (${res.turns.length} prises de parole) — Copier le bloc ci-dessous dans un fichier <code>.txt</code> UTF-8 pour IRaMuTeQ / Alceste / TXM.</em></p>`,
      `  <pre>${escapeHtml(res.text)}</pre>`,
      `</div>`,
    ].join("\n");

    return { html, text: res.text, turns: res.turns, corpusId: res.corpusId };
  }

  const api = {
    NNBSP,
    NBSP,
    isSupportedTranscriptFilename,
    escapeHtml,
    toSlug,
    applyFrenchTypography,
    stripInlineCueMarkup,
    appendWithoutRollingDuplicate,
    parseTranscript,
    formatAsCaqdasHtmlNote,
    formatAsIramuteqCorpus,
    formatAsIramuteqHtmlNote,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === "object") {
    root.LeScribeZoteroCleaner = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
