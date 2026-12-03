import io
import re
import zipfile
import zlib
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from typing import Tuple

from .models import UploadedFileMeta

MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB
SUPPORTED_EXTENSIONS = ("txt", "md", "markdown", "csv", "json", "html", "htm", "rtf", "docx", "pdf")


def format_bytes(size: int) -> str:
    if not size or size < 1024:
        return f"{size or 0} B"
    if size < 1024 * 1024:
        return f"{size / 1024:.1f} KB"
    return f"{size / (1024 * 1024):.2f} MB"


def normalize_document_text(text: str) -> str:
    cleaned = str(text or "").replace("\r\n", "\n").replace("\r", "\n")
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", cleaned)
    cleaned = re.sub(r"[ \t]+\n", "\n", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def count_words(text: str) -> int:
    trimmed = str(text or "").strip()
    return len(trimmed.split()) if trimmed else 0


class _HtmlTextExtractor(HTMLParser):
    BLOCK_TAGS = {
        "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "div", "section", "article",
        "blockquote", "pre", "tr", "dt", "dd", "figcaption", "header", "footer",
    }
    SKIP_TAGS = {"script", "style", "noscript", "svg", "template"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._chunks = []

    def handle_starttag(self, tag: str, attrs) -> None:
        tag = tag.lower()
        if tag in self.SKIP_TAGS:
            self._skip_depth += 1
            return
        if self._skip_depth > 0:
            return
        if tag == "br":
            self._chunks.append("\n")
        elif tag in self.BLOCK_TAGS and self._chunks and self._chunks[-1] != "\n":
            self._chunks.append("\n")

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in self.SKIP_TAGS:
            if self._skip_depth > 0:
                self._skip_depth -= 1
            return
        if self._skip_depth > 0:
            return
        if tag in ("td", "th"):
            self._chunks.append("\t")
        elif tag in self.BLOCK_TAGS and self._chunks and self._chunks[-1] != "\n":
            self._chunks.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        collapsed = re.sub(r"[ \t\r\n]+", " ", data)
        if collapsed.strip():
            self._chunks.append(collapsed)

    def get_text(self) -> str:
        lines = [line.rstrip("\t").strip() for line in "".join(self._chunks).split("\n")]
        return normalize_document_text("\n".join(lines))


def extract_from_html(raw_html: str) -> str:
    parser = _HtmlTextExtractor()
    parser.feed(raw_html)
    parser.close()
    return parser.get_text()


def _strip_rtf_group(text: str, group_keyword: str) -> str:
    needle = "{\\" + group_keyword
    out = text
    idx = out.find(needle)
    while idx != -1:
        depth = 0
        end = idx
        for i in range(idx, len(out)):
            if out[i] == "{":
                depth += 1
            elif out[i] == "}":
                depth -= 1
                if depth == 0:
                    end = i + 1
                    break
        out = out[:idx] + out[end:]
        idx = out.find(needle)
    return out


def extract_from_rtf(rtf_text: str) -> str:
    cleaned = str(rtf_text or "")
    for kw in ("fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "*"):
        cleaned = _strip_rtf_group(cleaned, kw)

    def _decode_unicode(match):
        n = int(match.group(1))
        if n < 0:
            n += 65536
        return chr(n)

    cleaned = re.sub(r"\\u(-?\d+)\??", _decode_unicode, cleaned)
    cleaned = re.sub(r"\\par[d]?", "\n", cleaned)
    cleaned = cleaned.replace("\\line", "\n").replace("\\tab", "\t")
    cleaned = re.sub(r"\\'([0-9a-fA-F]{2})", lambda m: chr(int(m.group(1), 16)), cleaned)
    cleaned = re.sub(r"\\[a-zA-Z]+-?\d* ?", "", cleaned)
    cleaned = cleaned.replace("{", "").replace("}", "")
    return normalize_document_text(cleaned)


def _local_name(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _extract_docx_paragraph_text(p_elem: ET.Element) -> str:
    parts = []
    for node in p_elem.iter():
        name = _local_name(node.tag)
        if name == "t" and node.text:
            parts.append(node.text)
        elif name == "tab":
            parts.append("\t")
        elif name in ("br", "cr"):
            parts.append("\n")
    return "".join(parts)


def extract_from_docx(raw_bytes: bytes) -> str:
    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("This .docx file does not appear to be a valid ZIP archive.") from exc

    with zf:
        if "word/document.xml" not in zf.namelist():
            raise ValueError("Could not find word/document.xml inside this .docx file.")
        xml_bytes = zf.read("word/document.xml")

    root = ET.fromstring(xml_bytes)
    body = None
    for elem in root:
        if _local_name(elem.tag) == "body":
            body = elem
            break
    if body is None:
        body = root

    blocks = []
    for child in body:
        name = _local_name(child.tag)
        if name == "p":
            txt = _extract_docx_paragraph_text(child)
            if txt.strip():
                blocks.append(txt)
        elif name == "tbl":
            for row in child:
                if _local_name(row.tag) != "tr":
                    continue
                cell_texts = []
                for cell in row:
                    if _local_name(cell.tag) != "tc":
                        continue
                    p_lines = []
                    for p in cell:
                        if _local_name(p.tag) == "p":
                            t = _extract_docx_paragraph_text(p).strip()
                            if t:
                                p_lines.append(t)
                    cell_texts.append(" ".join(p_lines))
                row_line = "\t".join(cell_texts).strip()
                if row_line:
                    blocks.append(row_line)

    result = normalize_document_text("\n\n".join(blocks))
    if not result:
        raise ValueError("No readable text was found inside this .docx document.")
    return result


def _decode_hex_to_unicode(hex_str: str) -> str:
    clean = re.sub(r"\s+", "", hex_str)
    if not clean:
        return ""
    if len(clean) <= 4:
        return chr(int(clean, 16))
    return "".join(chr(int(clean[i : i + 4], 16)) for i in range(0, len(clean) - 3, 4))


def _parse_to_unicode_cmap(cmap_text: str):
    cmap = {}
    key_len_bytes = 1

    for block in re.findall(r"beginbfchar([\s\S]*?)endbfchar", cmap_text):
        for src_hex, dst_hex in re.findall(r"<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>", block):
            if len(src_hex) >= 4:
                key_len_bytes = 2
            cmap[int(src_hex, 16)] = _decode_hex_to_unicode(dst_hex)

    for block in re.findall(r"beginbfrange([\s\S]*?)endbfrange", cmap_text):
        for s_hex, e_hex, arr in re.findall(r"<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([\s\S]*?)\]", block):
            if len(s_hex) >= 4:
                key_len_bytes = 2
            s_code, e_code = int(s_hex, 16), int(e_hex, 16)
            dsts = re.findall(r"<([0-9a-fA-F]+)>", arr)
            for idx, code in enumerate(range(s_code, e_code + 1)):
                if idx < len(dsts):
                    cmap[code] = _decode_hex_to_unicode(dsts[idx])

        for s_hex, e_hex, d_hex in re.findall(r"<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>", block):
            if len(s_hex) >= 4:
                key_len_bytes = 2
            s_code, e_code, d_start = int(s_hex, 16), int(e_hex, 16), int(d_hex, 16)
            if e_code - s_code <= 2048:
                for code in range(s_code, e_code + 1):
                    cmap[code] = chr(d_start + (code - s_code))

    return {"map": cmap, "key_len": key_len_bytes} if cmap else None


def _decode_pdf_literal_raw_bytes(text: str) -> bytes:
    out = bytearray()
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text):
            nxt = text[i + 1]
            if nxt in ("n", "r"):
                out.append(10)
                i += 2
            elif nxt == "t":
                out.append(9)
                i += 2
            elif nxt == "b":
                out.append(8)
                i += 2
            elif nxt == "f":
                out.append(12)
                i += 2
            elif nxt in ("(", ")", "\\"):
                out.append(ord(nxt))
                i += 2
            elif "0" <= nxt <= "7":
                m = re.match(r"[0-7]{1,3}", text[i + 1 :])
                oct_str = m.group(0) if m else nxt
                out.append(int(oct_str, 8))
                i += 1 + len(oct_str)
            else:
                out.append(ord(nxt) & 0xFF)
                i += 2
        else:
            out.append(ord(ch) & 0xFF)
            i += 1
    return bytes(out)


def _map_pdf_bytes(raw_bytes: bytes, cmap_obj) -> str:
    if not raw_bytes:
        return ""
    if len(raw_bytes) >= 2 and raw_bytes[0] == 0xFE and raw_bytes[1] == 0xFF:
        return "".join(chr((raw_bytes[i] << 8) | raw_bytes[i + 1]) for i in range(2, len(raw_bytes) - 1, 2))

    if cmap_obj and cmap_obj.get("map"):
        cmap = cmap_obj["map"]

        def _try(step: int):
            chars = []
            hits = 0
            for i in range(0, len(raw_bytes), step):
                code = (raw_bytes[i] << 8) | raw_bytes[i + 1] if step == 2 else raw_bytes[i]
                if code in cmap:
                    chars.append(cmap[code])
                    hits += 1
                elif step == 1 and 32 <= code <= 126:
                    chars.append(chr(code))
            return "".join(chars), hits

        if cmap_obj["key_len"] == 2 and len(raw_bytes) % 2 == 0:
            res2, hits2 = _try(2)
            if hits2 > 0:
                return res2
        res1, hits1 = _try(1)
        if hits1 > 0:
            return res1

    return raw_bytes.decode("latin1", errors="ignore")


def _extract_pdf_fallback(raw_bytes: bytes) -> str:
    latin1 = raw_bytes.decode("latin1", errors="ignore")
    objects_by_id = {m.group(1): m.group(2) for m in re.finditer(r"(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj", latin1)}
    cmaps_by_obj = {}
    merged_map = {}
    merged_key_len = 1
    content_streams = []

    def _decode_stream(dict_part: str, raw_stream: str) -> str:
        if re.search(r"/FlateDecode\b", dict_part):
            try:
                return zlib.decompress(raw_stream.encode("latin1")).decode("latin1", errors="ignore")
            except Exception:
                return ""
        if not re.search(r"/Filter\b", dict_part):
            return raw_stream
        return ""

    for oid, body in objects_by_id.items():
        sm = re.search(r"<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream", body)
        if not sm:
            continue
        decoded = _decode_stream(sm.group(1), sm.group(2))
        if not decoded:
            continue
        if "begincmap" in decoded or "beginbfchar" in decoded or "beginbfrange" in decoded:
            cmap = _parse_to_unicode_cmap(decoded)
            if cmap:
                cmaps_by_obj[oid] = cmap
                if cmap["key_len"] == 2:
                    merged_key_len = 2
                merged_map.update(cmap["map"])
        elif "Tj" in decoded or "TJ" in decoded:
            content_streams.append(decoded)

    if not content_streams:
        for sm in re.finditer(r"<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream", latin1):
            dec = _decode_stream(sm.group(1), sm.group(2))
            if dec and ("Tj" in dec or "TJ" in dec):
                content_streams.append(dec)

    font_lookup = {}
    for fname, fobj_id in re.findall(r"/([A-Za-z0-9_+-]+)\s+(\d+)\s+\d+\s+R", latin1):
        fbody = objects_by_id.get(fobj_id, "")
        tu = re.search(r"/ToUnicode\s+(\d+)\s+\d+\s+R", fbody)
        if tu and tu.group(1) in cmaps_by_obj:
            font_lookup[fname] = cmaps_by_obj[tu.group(1)]

    merged_cmap = {"map": merged_map, "key_len": merged_key_len} if merged_map else None
    chunks = []
    for cs in content_streams:
        bt_blocks = re.findall(r"BT[\s\S]*?ET", cs) or [cs]
        parts = []
        for block in bt_blocks:
            active_cmap = merged_cmap
            for m in re.finditer(
                r"/([A-Za-z0-9_+-]+)\s+[\d.]+\s+Tf|\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|\" )|<([0-9a-fA-F\s]+)>\s*(?:Tj|'|\" )|\[((?:[\s\S]*?))\]\s*TJ|(T\*|\s-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+T[dD])",
                block,
            ):
                if m.group(1) is not None:
                    active_cmap = font_lookup.get(m.group(1), merged_cmap)
                elif m.group(2) is not None:
                    parts.append(_map_pdf_bytes(_decode_pdf_literal_raw_bytes(m.group(2)), active_cmap))
                    parts.append(" ")
                elif m.group(3) is not None:
                    parts.append(_map_pdf_bytes(bytes.fromhex(re.sub(r"\s+", "", m.group(3))), active_cmap))
                    parts.append(" ")
                elif m.group(4) is not None:
                    tj_line = []
                    for tm in re.finditer(r"\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>|(-?\d+(?:\.\d+)?)", m.group(4)):
                        if tm.group(1) is not None:
                            tj_line.append(_map_pdf_bytes(_decode_pdf_literal_raw_bytes(tm.group(1)), active_cmap))
                        elif tm.group(2) is not None:
                            tj_line.append(_map_pdf_bytes(bytes.fromhex(re.sub(r"\s+", "", tm.group(2))), active_cmap))
                        elif tm.group(3) is not None and float(tm.group(3)) < -110:
                            tj_line.append(" ")
                    if tj_line:
                        parts.append("".join(tj_line))
                        parts.append(" ")
                elif m.group(5) is not None:
                    parts.append("\n")
        joined = "".join(parts).strip()
        if joined:
            chunks.append(joined)
    return normalize_document_text("\n".join(chunks))


def _looks_like_readable_human_text(text: str) -> bool:
    words = re.findall(r"[A-Za-z\u00C0-\u024F]{2,}", text)
    if len(words) < 6:
        return False
    normal_lower = [w for w in words if re.search(r"[a-z\u00E0-\u024F]", w) and re.search(r"[aeiouy\u00E0-\u024F]", w, re.I)]
    weird = len(re.findall(r"[$^~|\\][A-Z0-9]{4,}|[A-Z0-9]{6,}[a-z]?", text))
    if len(normal_lower) < max(3, len(words) * 0.35) and weird >= 2:
        return False
    return len(normal_lower) >= 4


def extract_from_pdf(raw_bytes: bytes) -> str:
    combined = ""
    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(io.BytesIO(raw_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
        combined = normalize_document_text("\n\n".join(p for p in pages if p.strip()))
    except ImportError:
        combined = _extract_pdf_fallback(raw_bytes)
    except Exception:
        combined = _extract_pdf_fallback(raw_bytes)

    if not combined or not _looks_like_readable_human_text(combined):
        raise ValueError(
            "Could not decode readable text from this PDF (it may use custom font encoding or scanned images). "
            "Save/export it as .docx or .txt, or paste the key points directly."
        )
    return combined


def parse_uploaded_file(file_name: str, raw_bytes: bytes) -> Tuple[str, UploadedFileMeta]:
    if not raw_bytes:
        raise ValueError("This file appears to be empty.")
    if len(raw_bytes) > MAX_FILE_BYTES:
        raise ValueError(
            f"File is too large ({format_bytes(len(raw_bytes))}). Maximum supported size is 10 MB."
        )

    ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    if ext not in SUPPORTED_EXTENSIONS:
        ext_label = f".{ext}" if ext else "unknown"
        raise ValueError(
            f'Unsupported file type "{ext_label}". Supported formats: TXT, MD, DOCX, PDF, HTML, CSV, RTF, JSON.'
        )

    if ext == "docx":
        text = extract_from_docx(raw_bytes)
    elif ext == "pdf":
        text = extract_from_pdf(raw_bytes)
    else:
        raw_text = raw_bytes.decode("utf-8", errors="replace")
        if ext in ("html", "htm"):
            text = extract_from_html(raw_text)
        elif ext == "rtf":
            text = extract_from_rtf(raw_text)
        else:
            # Keep TXT, MD, CSV, and JSON faithful to the original document content
            text = normalize_document_text(raw_text)

    if not text:
        raise ValueError("This file appears to be empty or contains no readable text.")

    warning = ""
    if len(text) > 15000:
        warning = (
            f"Document has {len(text):,} characters. Trim the extracted text below to under 15,000 characters "
            "to focus on the section you want quizzed."
        )

    meta = UploadedFileMeta(
        file_name=file_name,
        formatted_size=format_bytes(len(raw_bytes)),
        file_type=ext.upper(),
        char_count=len(text),
        word_count=count_words(text),
        warning=warning,
    )
    return text, meta
