"use strict";

/* global Zotero, Services */

var _pluginID = "srt-cleaner-fr@lescribeaudio.com";
var _registeredMenuIDs = [];
var _cleaner = null;

function _loadCleaner(rootURI) {
  const scope = {};
  Services.scriptloader.loadSubScript(`${rootURI}src/cleaner.js`, scope);
  return scope.LeScribeZoteroCleaner || (scope.module && scope.module.exports) || null;
}

function _stripExtension(name) {
  return String(name || "transcription").replace(/\.[^.\/\\]+$/, "").trim() || "transcription";
}

function _collectTranscriptAttachments(selectedItems) {
  const results = [];
  const seenIds = new Set();

  for (const item of selectedItems || []) {
    if (!item) continue;
    if (item.isAttachment && item.isAttachment()) {
      const name = (item.attachmentFilename || item.getField("title") || "").trim();
      if (_cleaner && _cleaner.isSupportedTranscriptFilename(name) && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        results.push(item);
      }
    } else if (item.isRegularItem && item.isRegularItem() && typeof item.getAttachments === "function") {
      const attIds = item.getAttachments();
      for (const attId of attIds) {
        const att = Zotero.Items.get(attId);
        if (!att) continue;
        const name = (att.attachmentFilename || att.getField("title") || "").trim();
        if (_cleaner && _cleaner.isSupportedTranscriptFilename(name) && !seenIds.has(att.id)) {
          seenIds.add(att.id);
          results.push(att);
        }
      }
    }
  }
  return results;
}

function _notifyProgress(headline, message, isError) {
  try {
    const pw = new Zotero.ProgressWindow({ closeOnClick: true });
    pw.changeHeadline(headline);
    const line = new pw.ItemProgress(
      isError ? "chrome://zotero/skin/cross.png" : "chrome://zotero/skin/tick.png",
      message
    );
    line.setProgress(100);
    pw.show();
    pw.startCloseTimer(4500);
  } catch (err) {
    Zotero.debug(`[LeScribeAudio Zotero] ${headline}: ${message}`);
  }
}

async function _processSelectedItems(selectedItems, mode) {
  if (!_cleaner) {
    _notifyProgress("Le Scribe Audio", "Module cleaner.js non chargé.", true);
    return;
  }

  const attachments = _collectTranscriptAttachments(selectedItems);
  if (!attachments.length) {
    _notifyProgress(
      "Le Scribe Audio — SRT/VTT Cleaner",
      "Sélectionnez une pièce jointe .srt, .vtt ou .txt (ou sa référence parente).",
      true
    );
    return;
  }

  let createdCount = 0;
  let totalTurns = 0;

  for (const att of attachments) {
    try {
      const filePath = await att.getFilePathAsync();
      if (!filePath) {
        Zotero.debug(`[LeScribeAudio Zotero] Missing local file for attachment ${att.id}`);
        continue;
      }

      const rawText = await Zotero.File.getContentsAsync(filePath);
      const rawName = (att.attachmentFilename || att.getField("title") || "entretien").trim();
      const baseTitle = _stripExtension(rawName);

      const formatted =
        mode === "iramuteq"
          ? _cleaner.formatAsIramuteqHtmlNote(rawText, {
              title: baseTitle,
              corpusId: baseTitle,
              frenchTypography: true,
              deduplicateRolling: true,
            })
          : _cleaner.formatAsCaqdasHtmlNote(rawText, {
              title: `${baseTitle} — Transcription propre (FR)`,
              keepTimecodes: true,
              frenchTypography: true,
              deduplicateRolling: true,
            });

      if (!formatted.html) {
        Zotero.debug(`[LeScribeAudio Zotero] Empty parsed transcript for ${rawName}`);
        continue;
      }

      const note = new Zotero.Item("note");
      note.libraryID = att.libraryID;
      if (att.parentID) {
        note.parentID = att.parentID;
      } else if (typeof att.getCollections === "function") {
        note.setCollections(att.getCollections());
      }
      note.setNote(formatted.html);
      note.addTag("Le Scribe Audio");
      note.addTag(mode === "iramuteq" ? "IRaMuTeQ" : "Transcription FR");
      await note.saveTx();

      createdCount += 1;
      totalTurns += formatted.turns.length;
    } catch (err) {
      Zotero.logError(err);
    }
  }

  if (createdCount > 0) {
    const label = mode === "iramuteq" ? "note(s) corpus IRaMuTeQ" : "note(s) propre(s) FR / CAQDAS";
    _notifyProgress(
      "Le Scribe Audio — SRT/VTT Cleaner",
      `${createdCount} ${label} créée(s) (${totalTurns} prises de parole).`,
      false
    );
  } else {
    _notifyProgress(
      "Le Scribe Audio — SRT/VTT Cleaner",
      "Aucun segment exploitable trouvé dans les fichiers sélectionnés.",
      true
    );
  }
}

function _getItemsFromContext(context) {
  if (context && Array.isArray(context.selectedItems) && context.selectedItems.length) {
    return context.selectedItems;
  }
  try {
    const pane = Zotero.getActiveZoteroPane();
    return pane ? pane.getSelectedItems() : [];
  } catch (_err) {
    return [];
  }
}

function install() {}

function uninstall() {}

function startup({ id, version, rootURI }) {
  _pluginID = id || _pluginID;
  _cleaner = _loadCleaner(rootURI);
  Zotero.debug(`[LeScribeAudio Zotero] Starting ${_pluginID} v${version}`);

  if (Zotero.MenuManager && typeof Zotero.MenuManager.registerMenu === "function") {
    const cleanMenuID = `${_pluginID}-clean-note-fr`;
    const iramuteqMenuID = `${_pluginID}-iramuteq-note-fr`;

    Zotero.MenuManager.registerMenu({
      menuID: cleanMenuID,
      pluginID: _pluginID,
      target: "main/library/item",
      menus: [
        {
          menuType: "menuitem",
          l10nID: null,
          label: "Le Scribe Audio : Créer note propre FR (Atlas.ti / NVivo)",
          onShowing: (_event, context) => {
            const items = _getItemsFromContext(context);
            return _collectTranscriptAttachments(items).length > 0;
          },
          onCommand: async (_event, context) => {
            await _processSelectedItems(_getItemsFromContext(context), "caqdas");
          },
        },
      ],
    });
    _registeredMenuIDs.push(cleanMenuID);

    Zotero.MenuManager.registerMenu({
      menuID: iramuteqMenuID,
      pluginID: _pluginID,
      target: "main/library/item",
      menus: [
        {
          menuType: "menuitem",
          l10nID: null,
          label: "Le Scribe Audio : Créer note corpus IRaMuTeQ (****)",
          onShowing: (_event, context) => {
            const items = _getItemsFromContext(context);
            return _collectTranscriptAttachments(items).length > 0;
          },
          onCommand: async (_event, context) => {
            await _processSelectedItems(_getItemsFromContext(context), "iramuteq");
          },
        },
      ],
    });
    _registeredMenuIDs.push(iramuteqMenuID);
  }
}

function shutdown() {
  if (Zotero.MenuManager && typeof Zotero.MenuManager.unregisterMenu === "function") {
    for (const menuID of _registeredMenuIDs) {
      try {
        Zotero.MenuManager.unregisterMenu(menuID);
      } catch (_err) {
        // Ignore already-unregistered menu IDs
      }
    }
  }
  _registeredMenuIDs = [];
  _cleaner = null;
  Zotero.debug(`[LeScribeAudio Zotero] Stopped ${_pluginID}`);
}
