(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  var MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
  var SUPPORTED_EXTENSIONS = ['txt', 'md', 'markdown', 'csv', 'json', 'html', 'htm', 'rtf', 'docx', 'pdf'];

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return (bytes || 0) + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function normalizeDocumentText(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function countWords(text) {
    var trimmed = String(text || '').trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }

  function extractFromHtml(rawHtml) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(rawHtml, 'text/html');
    doc.querySelectorAll('script, style, noscript, svg, template').forEach(function (el) {
      el.remove();
    });

    var blockTags = new Set([
      'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'DIV', 'SECTION', 'ARTICLE',
      'BLOCKQUOTE', 'PRE', 'TR', 'DT', 'DD', 'FIGCAPTION', 'HEADER', 'FOOTER'
    ]);

    var chunks = [];
    function walk(node) {
      if (node.nodeType === 3) {
        var txt = node.nodeValue.replace(/[ \t\r\n]+/g, ' ');
        if (txt.trim()) chunks.push(txt);
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'BR') {
        chunks.push('\n');
        return;
      }
      if (node.tagName === 'TD' || node.tagName === 'TH') {
        for (var j = 0; j < node.childNodes.length; j++) {
          walk(node.childNodes[j]);
        }
        chunks.push('\t');
        return;
      }
      var isBlock = blockTags.has(node.tagName);
      if (isBlock && chunks.length && chunks[chunks.length - 1] !== '\n') {
        chunks.push('\n');
      }
      for (var i = 0; i < node.childNodes.length; i++) {
        walk(node.childNodes[i]);
      }
      if (isBlock && chunks.length && chunks[chunks.length - 1] !== '\n') {
        chunks.push('\n');
      }
    }

    if (doc.body) {
      walk(doc.body);
    }

    var lines = chunks
      .join('')
      .split('\n')
      .map(function (l) { return l.replace(/\t+$/, '').trim(); });

    return normalizeDocumentText(lines.join('\n'));
  }

  function stripRtfGroup(text, groupKeyword) {
    var needle = '{\\' + groupKeyword;
    var out = text;
    var idx = out.indexOf(needle);
    while (idx !== -1) {
      var depth = 0;
      var end = idx;
      for (var i = idx; i < out.length; i++) {
        if (out[i] === '{') depth++;
        else if (out[i] === '}') {
          depth--;
          if (depth === 0) {
            end = i + 1;
            break;
          }
        }
      }
      out = out.slice(0, idx) + out.slice(end);
      idx = out.indexOf(needle);
    }
    return out;
  }

  function extractFromRtf(rtfText) {
    var cleaned = String(rtfText || '');
    ['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', '*'].forEach(function (kw) {
      cleaned = stripRtfGroup(cleaned, kw);
    });

    cleaned = cleaned
      .replace(/\\u(-?\d+)\??/g, function (_, code) {
        var n = parseInt(code, 10);
        if (n < 0) n += 65536;
        return String.fromCharCode(n);
      })
      .replace(/\\par[d]?/g, '\n')
      .replace(/\\line/g, '\n')
      .replace(/\\tab/g, '\t')
      .replace(/\\'[0-9a-fA-F]{2}/g, function (hex) {
        return String.fromCharCode(parseInt(hex.slice(2), 16));
      })
      .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
      .replace(/[{}]/g, '');

    return normalizeDocumentText(cleaned);
  }

  async function decompressBytes(compressedBytes, format) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Your browser does not support built-in stream decompression for compressed documents.');
    }
    var stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream(format));
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function extractZipEntryText(arrayBuffer, targetEntryName) {
    var bytes = new Uint8Array(arrayBuffer);
    var view = new DataView(arrayBuffer);

    var eocdOffset = -1;
    var minOffset = Math.max(0, bytes.length - 65557);
    for (var i = bytes.length - 22; i >= minOffset; i--) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 0x05 &&
        bytes[i + 3] === 0x06
      ) {
        eocdOffset = i;
        break;
      }
    }

    if (eocdOffset === -1) {
      throw new Error('This .docx file does not appear to be a valid ZIP archive.');
    }

    var cdOffset = view.getUint32(eocdOffset + 16, true);
    var totalEntries = view.getUint16(eocdOffset + 10, true);
    var decoder = new TextDecoder('utf-8');
    var cursor = cdOffset;

    for (var entryIdx = 0; entryIdx < totalEntries; entryIdx++) {
      if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
        break;
      }
      var method = view.getUint16(cursor + 10, true);
      var compSize = view.getUint32(cursor + 20, true);
      var nameLen = view.getUint16(cursor + 28, true);
      var extraLen = view.getUint16(cursor + 30, true);
      var commentLen = view.getUint16(cursor + 32, true);
      var localHeaderOffset = view.getUint32(cursor + 42, true);

      var entryName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
      cursor += 46 + nameLen + extraLen + commentLen;

      if (entryName === targetEntryName) {
        if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
          throw new Error('Corrupted .docx entry header.');
        }
        var lNameLen = view.getUint16(localHeaderOffset + 26, true);
        var lExtraLen = view.getUint16(localHeaderOffset + 28, true);
        var dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
        var rawSlice = bytes.subarray(dataStart, dataStart + compSize);

        var outBytes;
        if (method === 0) {
          outBytes = rawSlice;
        } else if (method === 8) {
          outBytes = await decompressBytes(rawSlice, 'deflate-raw');
        } else {
          throw new Error('Unsupported ZIP compression method (' + method + ') in .docx file.');
        }
        return decoder.decode(outBytes);
      }
    }

    throw new Error('Could not find word/document.xml inside this .docx file.');
  }

  function extractDocxParagraphText(pNode) {
    var parts = [];
    function walk(node) {
      var local = node.localName || node.nodeName;
      if (local === 't') {
        parts.push(node.textContent || '');
        return;
      }
      if (local === 'tab') {
        parts.push('\t');
        return;
      }
      if (local === 'br' || local === 'cr') {
        parts.push('\n');
        return;
      }
      for (var c = 0; c < node.childNodes.length; c++) {
        walk(node.childNodes[c]);
      }
    }
    walk(pNode);
    return parts.join('');
  }

  async function extractFromDocx(arrayBuffer) {
    var xmlString = await extractZipEntryText(arrayBuffer, 'word/document.xml');
    var parser = new DOMParser();
    var xmlDoc = parser.parseFromString(xmlString, 'application/xml');
    var body = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.documentElement;

    var blocks = [];
    if (body) {
      for (var i = 0; i < body.childNodes.length; i++) {
        var child = body.childNodes[i];
        var local = child.localName || child.nodeName;
        if (local === 'p') {
          var pText = extractDocxParagraphText(child);
          if (pText.trim()) blocks.push(pText);
        } else if (local === 'tbl') {
          var rows = child.getElementsByTagName('w:tr');
          if (!rows || rows.length === 0) rows = child.getElementsByTagNameNS('*', 'tr');
          for (var r = 0; r < rows.length; r++) {
            var cells = rows[r].getElementsByTagName('w:tc');
            if (!cells || cells.length === 0) cells = rows[r].getElementsByTagNameNS('*', 'tc');
            var cellTexts = [];
            for (var c = 0; c < cells.length; c++) {
              var cellParagraphs = cells[c].getElementsByTagName('w:p');
              if (!cellParagraphs || cellParagraphs.length === 0) {
                cellParagraphs = cells[c].getElementsByTagNameNS('*', 'p');
              }
              var pLines = [];
              for (var cp = 0; cp < cellParagraphs.length; cp++) {
                var t = extractDocxParagraphText(cellParagraphs[cp]).trim();
                if (t) pLines.push(t);
              }
              cellTexts.push(pLines.join(' '));
            }
            var rowLine = cellTexts.join('\t').trim();
            if (rowLine) blocks.push(rowLine);
          }
        }
      }
    }

    var result = normalizeDocumentText(blocks.join('\n\n'));
    if (!result) {
      throw new Error('No readable text was found inside this .docx document.');
    }
    return result;
  }

  function decodeHexToUnicode(hexStr) {
    var clean = hexStr.replace(/\s+/g, '');
    if (!clean) return '';
    if (clean.length <= 4) {
      var code = parseInt(clean, 16);
      return isNaN(code) ? '' : String.fromCodePoint(code);
    }
    var out = '';
    for (var i = 0; i + 3 < clean.length; i += 4) {
      var unit = parseInt(clean.slice(i, i + 4), 16);
      if (!isNaN(unit)) out += String.fromCharCode(unit);
    }
    return out;
  }

  function parseToUnicodeCMap(cmapText) {
    var map = {};
    var keyLenBytes = 1;

    var bfcharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
    var blockMatch;
    while ((blockMatch = bfcharRegex.exec(cmapText)) !== null) {
      var lineRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
      var lm;
      while ((lm = lineRegex.exec(blockMatch[1])) !== null) {
        var srcHex = lm[1].toUpperCase();
        var srcCode = parseInt(srcHex, 16);
        if (srcHex.length >= 4) keyLenBytes = 2;
        map[srcCode] = decodeHexToUnicode(lm[2]);
      }
    }

    var bfrangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((blockMatch = bfrangeRegex.exec(cmapText)) !== null) {
      var rangeBody = blockMatch[1];
      var arrayRangeRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([\s\S]*?)\]/g;
      var rm;
      while ((rm = arrayRangeRegex.exec(rangeBody)) !== null) {
        var startCode = parseInt(rm[1], 16);
        var endCode = parseInt(rm[2], 16);
        if (rm[1].length >= 4) keyLenBytes = 2;
        var dstHexes = rm[3].match(/<([0-9a-fA-F]+)>/g) || [];
        for (var c = startCode; c <= endCode && c - startCode < dstHexes.length; c++) {
          map[c] = decodeHexToUnicode(dstHexes[c - startCode].slice(1, -1));
        }
      }

      var seqRangeRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
      while ((rm = seqRangeRegex.exec(rangeBody)) !== null) {
        var sCode = parseInt(rm[1], 16);
        var eCode = parseInt(rm[2], 16);
        var dstStart = parseInt(rm[3], 16);
        if (rm[1].length >= 4) keyLenBytes = 2;
        if (eCode - sCode <= 2048) {
          for (var code = sCode; code <= eCode; code++) {
            map[code] = String.fromCodePoint(dstStart + (code - sCode));
          }
        }
      }
    }

    return Object.keys(map).length > 0 ? { map: map, keyLenBytes: keyLenBytes } : null;
  }

  function decodePdfLiteralRawBytes(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === '\\' && i + 1 < str.length) {
        var next = str[i + 1];
        if (next === 'n') { bytes.push(10); i++; }
        else if (next === 'r') { bytes.push(10); i++; }
        else if (next === 't') { bytes.push(9); i++; }
        else if (next === 'b') { bytes.push(8); i++; }
        else if (next === 'f') { bytes.push(12); i++; }
        else if (next === '(' || next === ')' || next === '\\') { bytes.push(next.charCodeAt(0)); i++; }
        else if (/[0-7]/.test(next)) {
          var oct = next;
          if (i + 2 < str.length && /[0-7]/.test(str[i + 2])) oct += str[i + 2];
          if (i + 3 < str.length && /[0-7]/.test(str[i + 3]) && oct.length === 2) oct += str[i + 3];
          bytes.push(parseInt(oct, 8));
          i += oct.length;
        } else {
          bytes.push(next.charCodeAt(0));
          i++;
        }
      } else {
        bytes.push(str.charCodeAt(i) & 0xff);
      }
    }
    return bytes;
  }

  function mapPdfBytesWithCMap(rawBytes, cmapObj) {
    if (!rawBytes || rawBytes.length === 0) return '';

    if (rawBytes.length >= 2 && rawBytes[0] === 0xfe && rawBytes[1] === 0xff) {
      var utf16 = '';
      for (var u = 2; u + 1 < rawBytes.length; u += 2) {
        utf16 += String.fromCharCode((rawBytes[u] << 8) | rawBytes[u + 1]);
      }
      return utf16;
    }

    if (cmapObj && cmapObj.map) {
      function tryDecode(step) {
        var out = '';
        var mappedHits = 0;
        for (var i = 0; i < rawBytes.length; i += step) {
          var code = step === 2 ? (rawBytes[i] << 8) | rawBytes[i + 1] : rawBytes[i];
          if (cmapObj.map[code] !== undefined) {
            out += cmapObj.map[code];
            mappedHits++;
          } else if (step === 1 && code >= 32 && code <= 126) {
            out += String.fromCharCode(code);
          }
        }
        return { out: out, hits: mappedHits };
      }

      if (cmapObj.keyLenBytes === 2 && rawBytes.length % 2 === 0) {
        var res2 = tryDecode(2);
        if (res2.hits > 0) return res2.out;
      }
      var res1 = tryDecode(1);
      if (res1.hits > 0) return res1.out;
    }

    var fallback = '';
    for (var k = 0; k < rawBytes.length; k++) {
      fallback += String.fromCharCode(rawBytes[k]);
    }
    return fallback;
  }

  function decodePdfToken(literalInner, hexInner, cmapObj) {
    if (literalInner !== undefined) {
      return mapPdfBytesWithCMap(decodePdfLiteralRawBytes(literalInner), cmapObj);
    }
    if (hexInner !== undefined) {
      var cleanHex = hexInner.replace(/\s+/g, '');
      var bytes = [];
      for (var i = 0; i + 1 < cleanHex.length; i += 2) {
        bytes.push(parseInt(cleanHex.slice(i, i + 2), 16));
      }
      return mapPdfBytesWithCMap(bytes, cmapObj);
    }
    return '';
  }

  function extractPdfTextFromContentStream(streamText, fontCMapLookup, mergedCMap) {
    var parts = [];
    var btBlocks = streamText.match(/BT[\s\S]*?ET/g) || [streamText];

    btBlocks.forEach(function (block) {
      var activeCMap = mergedCMap;
      var regex = /\/([A-Za-z0-9_+-]+)\s+[\d.]+\s+Tf|\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")|<([0-9a-fA-F\s]+)>\s*(?:Tj|'|")|\[((?:[\s\S]*?))\]\s*TJ|(T\*|\s-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+T[dD])/g;
      var match;
      while ((match = regex.exec(block)) !== null) {
        if (match[1] !== undefined) {
          activeCMap = fontCMapLookup[match[1]] || mergedCMap;
        } else if (match[2] !== undefined || match[3] !== undefined) {
          var decoded = decodePdfToken(match[2], match[3], activeCMap);
          if (decoded) {
            parts.push(decoded);
            parts.push(' ');
          }
        } else if (match[4] !== undefined) {
          var tokenRegex = /\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>|(-?\d+(?:\.\d+)?)/g;
          var tokenMatch;
          var tjLine = '';
          while ((tokenMatch = tokenRegex.exec(match[4])) !== null) {
            if (tokenMatch[1] !== undefined || tokenMatch[2] !== undefined) {
              tjLine += decodePdfToken(tokenMatch[1], tokenMatch[2], activeCMap);
            } else if (tokenMatch[3] !== undefined) {
              var kern = parseFloat(tokenMatch[3]);
              if (kern < -110) {
                tjLine += ' ';
              }
            }
          }
          if (tjLine) {
            parts.push(tjLine);
            parts.push(' ');
          }
        } else if (match[5] !== undefined) {
          parts.push('\n');
        }
      }
    });

    return parts.join('');
  }

  function looksLikeReadableHumanText(text) {
    var words = text.match(/[A-Za-z\u00C0-\u024F]{2,}/g) || [];
    if (words.length < 6) return false;

    // Detect custom-glyph cipher garbage like "$XWRPDWLRQ ((FHO7DVNVXLQ3DQGDV"
    var normalLowerWords = words.filter(function (w) {
      return /[a-z\u00E0-\u024F]/.test(w) && /[aeiouy\u00E0-\u024F]/i.test(w);
    });
    var weirdSymbolTokens = (text.match(/[$^~|\\]{1}[A-Z0-9]{4,}|[A-Z0-9]{6,}[a-z]?/g) || []).length;
    if (normalLowerWords.length < Math.max(3, words.length * 0.35) && weirdSymbolTokens >= 2) {
      return false;
    }
    return normalLowerWords.length >= 4;
  }

  async function extractFromPdf(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer);
    var latin1 = '';
    for (var i = 0; i < bytes.length; i++) {
      latin1 += String.fromCharCode(bytes[i]);
    }

    var objectsById = {};
    var objRegex = /(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g;
    var objMatch;
    while ((objMatch = objRegex.exec(latin1)) !== null) {
      objectsById[objMatch[1]] = objMatch[2];
    }

    var cmapsByObjId = {};
    var mergedMap = {};
    var mergedKeyLen = 1;
    var contentStreams = [];

    async function decodeStream(dict, rawStream) {
      if (/\/FlateDecode\b/.test(dict)) {
        try {
          var streamBytes = new Uint8Array(rawStream.length);
          for (var k = 0; k < rawStream.length; k++) {
            streamBytes[k] = rawStream.charCodeAt(k);
          }
          var inflated = await decompressBytes(streamBytes, 'deflate');
          return new TextDecoder('latin1').decode(inflated);
        } catch (e) {
          return '';
        }
      }
      if (!/\/Filter\b/.test(dict)) {
        return rawStream;
      }
      return '';
    }

    var objIds = Object.keys(objectsById);
    for (var idx = 0; idx < objIds.length; idx++) {
      var oid = objIds[idx];
      var body = objectsById[oid];
      var sm = body.match(/<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/);
      if (!sm) continue;
      var decoded = await decodeStream(sm[1], sm[2]);
      if (!decoded) continue;

      if (decoded.indexOf('begincmap') !== -1 || decoded.indexOf('beginbfchar') !== -1 || decoded.indexOf('beginbfrange') !== -1) {
        var cmap = parseToUnicodeCMap(decoded);
        if (cmap) {
          cmapsByObjId[oid] = cmap;
          if (cmap.keyLenBytes === 2) mergedKeyLen = 2;
          Object.keys(cmap.map).forEach(function (k) {
            mergedMap[k] = cmap.map[k];
          });
        }
      } else if (decoded.indexOf('Tj') !== -1 || decoded.indexOf('TJ') !== -1) {
        contentStreams.push(decoded);
      }
    }

    // Fallback scan for any streams outside matched obj wrappers
    if (contentStreams.length === 0) {
      var rawStreamRegex = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
      var rm;
      while ((rm = rawStreamRegex.exec(latin1)) !== null) {
        var dec = await decodeStream(rm[1], rm[2]);
        if (dec && (dec.indexOf('Tj') !== -1 || dec.indexOf('TJ') !== -1)) {
          contentStreams.push(dec);
        }
      }
    }

    // Map PDF font resource names (/F1, /TT0, etc.) to their ToUnicode CMap
    var fontCMapLookup = {};
    var fontRefRegex = /\/([A-Za-z0-9_+-]+)\s+(\d+)\s+\d+\s+R/g;
    var fm;
    while ((fm = fontRefRegex.exec(latin1)) !== null) {
      var fontName = fm[1];
      var fontObjBody = objectsById[fm[2]];
      if (!fontObjBody) continue;
      var toUni = fontObjBody.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
      if (toUni && cmapsByObjId[toUni[1]]) {
        fontCMapLookup[fontName] = cmapsByObjId[toUni[1]];
      }
    }

    var mergedCMap = Object.keys(mergedMap).length > 0 ? { map: mergedMap, keyLenBytes: mergedKeyLen } : null;
    var extractedChunks = contentStreams
      .map(function (cs) {
        return extractPdfTextFromContentStream(cs, fontCMapLookup, mergedCMap).trim();
      })
      .filter(Boolean);

    var combined = normalizeDocumentText(extractedChunks.join('\n'));

    if (!combined || !looksLikeReadableHumanText(combined)) {
      throw new Error(
        'Could not decode readable text from this PDF (it may use custom font encoding or scanned images). Save/export it as .docx or .txt, or paste the key points directly.'
      );
    }

    return combined;
  }

  async function parseFile(file) {
    if (!file) {
      throw new Error('No file was selected.');
    }

    if (file.size > MAX_FILE_BYTES) {
      throw new Error('File is too large (' + formatBytes(file.size) + '). Maximum supported size is 10 MB.');
    }

    var name = file.name || 'document';
    var extMatch = name.toLowerCase().match(/\.([a-z0-9]+)$/);
    var ext = extMatch ? extMatch[1] : '';

    if (SUPPORTED_EXTENSIONS.indexOf(ext) === -1) {
      throw new Error(
        'Unsupported file type "' + (ext ? '.' + ext : 'unknown') + '". Supported formats: TXT, MD, DOCX, PDF, HTML, CSV, RTF, JSON.'
      );
    }

    var text = '';
    if (ext === 'docx') {
      var docxBuf = await file.arrayBuffer();
      text = await extractFromDocx(docxBuf);
    } else if (ext === 'pdf') {
      var pdfBuf = await file.arrayBuffer();
      text = await extractFromPdf(pdfBuf);
    } else {
      var raw = await file.text();
      if (ext === 'html' || ext === 'htm') {
        text = extractFromHtml(raw);
      } else if (ext === 'rtf') {
        text = extractFromRtf(raw);
      } else {
        text = normalizeDocumentText(raw);
      }
    }

    if (!text) {
      throw new Error('This file appears to be empty or contains no readable text.');
    }

    return {
      fileName: name,
      fileSize: file.size,
      formattedSize: formatBytes(file.size),
      fileType: ext.toUpperCase(),
      text: text,
      charCount: text.length,
      wordCount: countWords(text),
      warning: ''
    };
  }

  QuizApp.DocumentParser = {
    SUPPORTED_EXTENSIONS: SUPPORTED_EXTENSIONS,
    formatBytes: formatBytes,
    countWords: countWords,
    parseFile: parseFile
  };
})(window);
