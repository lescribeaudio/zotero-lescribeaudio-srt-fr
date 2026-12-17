import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const cleaner = require(path.join(rootDir, "src", "cleaner.js"));

test("isSupportedTranscriptFilename accepts .srt, .vtt, .txt only", () => {
  assert.equal(cleaner.isSupportedTranscriptFilename("entretien_P1.srt"), true);
  assert.equal(cleaner.isSupportedTranscriptFilename("SEANCE_2026.VTT"), true);
  assert.equal(cleaner.isSupportedTranscriptFilename("notes_verbatim.txt"), true);
  assert.equal(cleaner.isSupportedTranscriptFilename("article.pdf"), false);
  assert.equal(cleaner.isSupportedTranscriptFilename("audio.mp3"), false);
  assert.equal(cleaner.isSupportedTranscriptFilename(""), false);
});

test("applyFrenchTypography adds French non-breaking spaces without breaking URLs or times", () => {
  const input =
    'Bonjour ! Rendez-vous à 14:30 sur https://lescribeaudio.com/outils : « merci » ? Oui ; 60 € soit 50 % !';
  const out = cleaner.applyFrenchTypography(input);

  assert.ok(out.includes("Bonjour\u202F!"), "narrow NBSP before !");
  assert.ok(out.includes("14:30"), "time 14:30 preserved");
  assert.ok(out.includes("https://lescribeaudio.com/outils"), "URL preserved intact");
  assert.ok(out.includes("\u00A0:"), "NBSP before colon");
  assert.ok(out.includes("«\u00A0merci\u00A0»"), "NBSP inside French guillemets");
  assert.ok(out.includes("\u202F?"), "narrow NBSP before ?");
  assert.ok(out.includes("\u202F;"), "narrow NBSP before ;");
  assert.ok(out.includes("60\u00A0€"), "NBSP before euro sign");
  assert.ok(out.includes("50\u202F%"), "narrow NBSP before %");
});

test("parseTranscript parses SRT cues, merges consecutive speaker turns, and strips markup", () => {
  const srt = [
    "1",
    "00:00:01,000 --> 00:00:04,500",
    "Chercheur : Bonjour, pouvez-vous décrire votre parcours ?",
    "",
    "2",
    "00:00:04,600 --> 00:00:08,200",
    "<i>Enquêté P1 :</i> Bien sûr ! J'ai commencé en 2018",
    "",
    "3",
    "00:00:08,300 --> 00:00:12,000",
    "Enquêté P1 : dans une commune rurale près de Rennes.",
  ].join("\n");

  const turns = cleaner.parseTranscript(srt);
  assert.equal(turns.length, 2);
  assert.equal(turns[0].speaker, "Chercheur");
  assert.equal(turns[0].tc, "00:00:01");
  assert.ok(turns[0].text.includes("parcours\u202F?"));
  assert.equal(turns[1].speaker, "Enquêté P1");
  assert.equal(turns[1].tc, "00:00:04");
  assert.ok(turns[1].text.includes("Bien sûr\u202F! J'ai commencé en 2018 dans une commune rurale près de Rennes."));
});

test("parseTranscript parses WebVTT with <v Speaker> tags, NOTE blocks, and rolling caption dedup", () => {
  const vtt = [
    "WEBVTT",
    "Kind: captions",
    "Language: fr",
    "",
    "NOTE Ceci est un commentaire interne à ignorer",
    "sur deux lignes",
    "",
    "00:01:02.100 --> 00:01:05.000",
    "<v Mme Dubois>Nous avons mené vingt entretiens semi-directifs</v>",
    "",
    "00:01:05.000 --> 00:01:08.000",
    "<v Mme Dubois>vingt entretiens semi-directifs dans trois départements.</v>",
    "",
    "00:01:08.500 --> 00:01:11.000",
    "<v M. Martin>Et quels résultats avez-vous observés ?</v>",
  ].join("\n");

  const turns = cleaner.parseTranscript(vtt);
  assert.equal(turns.length, 2);
  assert.equal(turns[0].speaker, "Mme Dubois");
  assert.equal(turns[0].tc, "00:01:02");
  assert.equal(
    turns[0].text,
    "Nous avons mené vingt entretiens semi-directifs dans trois départements."
  );
  assert.equal(turns[1].speaker, "M. Martin");
  assert.equal(turns[1].tc, "00:01:08");
  assert.ok(turns[1].text.includes("observés\u202F?"));
});

test("parseTranscript handles timestamped .txt verbatim transcripts", () => {
  const txt = [
    "[00:02:10] Enquêté P2 : C'était une période très dense.",
    "On avait beaucoup de réunions le matin.",
    "[00:03:00] Chercheur : Merci pour cette précision !",
  ].join("\n");

  const turns = cleaner.parseTranscript(txt);
  assert.equal(turns.length, 2);
  assert.equal(turns[0].tc, "00:02:10");
  assert.equal(turns[0].speaker, "Enquêté P2");
  assert.ok(turns[0].text.includes("très dense. On avait beaucoup de réunions le matin."));
  assert.equal(turns[1].tc, "00:03:00");
  assert.equal(turns[1].speaker, "Chercheur");
});

test("formatAsIramuteqCorpus strips forbidden asterisks and produces valid starred headers", () => {
  const raw = [
    "1",
    "00:00:05,000 --> 00:00:10,000",
    "Enquêté P1 : Le projet *pilote* a été validé à 100 % !",
  ].join("\n");

  const res = cleaner.formatAsIramuteqCorpus(raw, {
    corpusId: "Entretien Été 2026",
    variables: { theme: "Santé Publique" },
  });

  assert.equal(res.corpusId, "entretien_ete_2026");
  assert.ok(res.text.startsWith("**** *entretien_entretien_ete_2026 *theme_sante_publique\n"));
  assert.ok(res.text.includes("-*loc_enquete_p1\n"));
  // No literal asterisk inside the spoken text line
  const spokenLine = res.text.trim().split("\n").pop();
  assert.equal(spokenLine.includes("*"), false);
  assert.ok(spokenLine.includes("Le projet pilote a été validé à 100\u202F%\u202F!"));
});

test("formatAsCaqdasHtmlNote and formatAsIramuteqHtmlNote escape HTML safely", () => {
  const raw = "00:00:01,000 --> 00:00:03,000\nEnquêté P1 : Test <script>alert(1)</script> & réussite !";
  const caqdas = cleaner.formatAsCaqdasHtmlNote(raw, { title: "Entretien <01>" });
  assert.ok(caqdas.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(caqdas.html.includes("&amp; réussite\u202F!"));
  assert.ok(caqdas.html.includes("<code>[00:00:01]</code>"));
  assert.equal(caqdas.html.includes("<script>"), false);

  const ira = cleaner.formatAsIramuteqHtmlNote(raw, { title: "Entretien <01>" });
  assert.ok(ira.html.includes("<pre>"));
  assert.ok(ira.html.includes("&amp; réussite\u202F!"));
  assert.equal(ira.html.includes("<script>"), false);
});

test("Zotero 7 manifest.json, update.json, and registry meta.json are consistent and valid", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"));
  const update = JSON.parse(fs.readFileSync(path.join(rootDir, "update.json"), "utf8"));
  const meta = JSON.parse(
    fs.readFileSync(path.join(rootDir, "zotero-plugin-registry-meta.json"), "utf8")
  );

  assert.equal(manifest.manifest_version, 2);
  assert.equal(manifest.applications.zotero.id, "srt-cleaner-fr@lescribeaudio.com");
  assert.equal(
    manifest.homepage_url,
    "https://lescribeaudio.com/transcription-audio-iramuteq-atlasti-analyse-textuelle"
  );
  assert.equal(manifest.applications.zotero.strict_min_version, "7.0");

  const addonUpdates = update.addons["srt-cleaner-fr@lescribeaudio.com"].updates;
  assert.ok(Array.isArray(addonUpdates) && addonUpdates.length >= 1);
  assert.equal(addonUpdates[0].version, manifest.version);
  assert.ok(addonUpdates[0].update_link.endsWith(".xpi"));

  assert.equal(meta.id, manifest.applications.zotero.id);
  assert.equal(meta.update_json, manifest.applications.zotero.update_url);
  assert.equal(meta.homepage, manifest.homepage_url);
});
