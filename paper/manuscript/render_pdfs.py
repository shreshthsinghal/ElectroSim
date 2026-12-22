"""Compile manuscript.tex + supporting_information.tex + references.bib into
publication-typeset RSC Digital Discovery PDF previews using Chrome headless.
Resolves all \\cite (in exact document order), \\ref, equations, tables,
figures, and bibliography entries directly from the canonical .tex and .bib
sources so PDFs stay 100% synchronized.
"""
from __future__ import annotations

import base64
import html
import pathlib
import re
import subprocess
import sys

MAN_DIR = pathlib.Path(__file__).resolve().parent
FIG_DIR = MAN_DIR / "figures"
CHROME = pathlib.Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
if not CHROME.exists():
    CHROME = pathlib.Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")


def parse_bib(bib_path: pathlib.Path) -> dict[str, dict[str, str]]:
    text = bib_path.read_text(encoding="utf-8")
    entries: dict[str, dict[str, str]] = {}
    pattern = re.compile(r"@(\w+)\s*\{\s*([^,\s]+)\s*,", re.MULTILINE)
    matches = list(pattern.finditer(text))
    for i, m in enumerate(matches):
        etype = m.group(1).lower()
        key = m.group(2).strip()
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = text[start:end]
        fields: dict[str, str] = {"_type": etype}
        pos = 0
        while pos < len(body):
            fm = re.search(r"([a-zA-Z_]+)\s*=\s*", body[pos:])
            if not fm:
                break
            fname = fm.group(1).lower()
            vstart = pos + fm.end()
            if vstart >= len(body):
                break
            if body[vstart] == "{":
                depth = 0
                j = vstart
                while j < len(body):
                    if body[j] == "{":
                        depth += 1
                    elif body[j] == "}":
                        depth -= 1
                        if depth == 0:
                            break
                    j += 1
                val = body[vstart + 1 : j]
                pos = j + 1
            elif body[vstart] == '"':
                j = body.find('"', vstart + 1)
                val = body[vstart + 1 : j] if j > 0 else ""
                pos = (j + 1) if j > 0 else len(body)
            else:
                j = body.find(",", vstart)
                val = body[vstart:j].strip() if j > 0 else body[vstart:].strip()
                pos = (j + 1) if j > 0 else len(body)
            fields[fname] = val.strip()
        entries[key] = fields
    return entries


def tex_accents_to_unicode(s: str, is_bib_title: bool = False) -> str:
    reps = [
        (r"\'a", "á"), (r"\'e", "é"), (r"\'i", "í"), (r"\'o", "ó"), (r"\'u", "ú"),
        (r"\'{\i}", "í"), (r"\'{i}", "í"), (r"\'c", "ć"), (r"\'n", "ń"),
        (r"\'{e}", "é"), (r"\'{a}", "á"), (r"\'{o}", "ó"), (r"\'{u}", "ú"), (r"\'{c}", "ć"),
        (r'\"a', "ä"), (r'\"o', "ö"), (r'\"u', "ü"), (r'\"{a}', "ä"), (r'\"{o}', "ö"), (r'\"{u}', "ü"),
        (r"\v{S}", "Š"), (r"\v{s}", "š"), (r"\v{c}", "č"), (r"\v{C}", "Č"),
        (r"\v{r}", "ř"), (r"\v{e}", "ě"), (r"\v{Z}", "Ž"), (r"\v{z}", "ž"),
        (r"\c{c}", "ç"), (r"\c{C}", "Ç"),
        (r"\&", "&amp;"), (r"\%", "%"), (r"\_", "_"), (r"\#", "#"),
        (r"\textendash", "–"), (r"\textemdash", " - "),
        (r"``", "“"), (r"''", "”"), (r"--", "–"), (r"~", "&nbsp;"),
    ]
    for a, b in reps:
        s = s.replace(a, b)
    s = re.sub(r"\\texttt\{([^}]*)\}", r"<code>\1</code>", s)
    s = re.sub(r"\$\\alpha\$", "α", s)
    if is_bib_title:
        s = re.sub(r"_\{([^}]*)\}", r"<sub>\1</sub>", s)
        s = re.sub(r"\^\{([^}]*)\}", r"<sup>\1</sup>", s)
        s = re.sub(r"_([A-Za-z0-9])", r"<sub>\1</sub>", s)
    s = re.sub(r"\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\{([^{}]*)\}", r"\1", s)
    s = s.replace("$", "")
    return s


def format_authors_rsc(raw: str) -> str:
    parts = [p.strip() for p in re.split(r"\s+and\s+", raw) if p.strip()]
    out = []
    for p in parts:
        if p.lower() == "others":
            out.append("<i>et al.</i>")
            continue
        p = tex_accents_to_unicode(p)
        if "," in p:
            fam, giv = [x.strip() for x in p.split(",", 1)]
            inits = " ".join(w[0] + "." for w in re.split(r"[\s\-]+", giv) if w)
            out.append(f"{inits} {fam}")
        else:
            out.append(p)
    if len(out) > 6 and out[-1] != "<i>et al.</i>":
        return ", ".join(out[:6]) + " <i>et al.</i>"
    if len(out) >= 2 and out[-1] != "<i>et al.</i>":
        return ", ".join(out[:-1]) + " and " + out[-1]
    return ", ".join(out)


def format_bib_entry(e: dict[str, str]) -> str:
    auth = format_authors_rsc(e.get("author", ""))
    title = tex_accents_to_unicode(e.get("title", ""), is_bib_title=True)
    year = e.get("year", "")
    doi = e.get("doi", "")
    t = e.get("_type", "article")
    if t == "article":
        j = tex_accents_to_unicode(e.get("journal", ""))
        vol = e.get("volume", "")
        pg = tex_accents_to_unicode(e.get("pages", ""))
        s = f"{auth}, {title}, <i>{j}</i>, {year}"
        if vol:
            s += f", <b>{vol}</b>"
        if pg:
            s += f", {pg}"
        s += "."
    elif t == "book":
        pub = tex_accents_to_unicode(e.get("publisher", ""))
        ed = tex_accents_to_unicode(e.get("edition", ""))
        ed_str = f", {ed} edn" if ed else ""
        s = f"{auth}, <i>{title}</i>{ed_str}, {pub}, {year}."
    elif t == "inproceedings":
        bk = tex_accents_to_unicode(e.get("booktitle", ""))
        vol = e.get("volume", "")
        pg = tex_accents_to_unicode(e.get("pages", ""))
        s = f"{auth}, {title}, in <i>{bk}</i>, {year}"
        if vol:
            s += f", vol. {vol}"
        if pg:
            s += f", pp. {pg}"
        s += "."
    else:
        pub = tex_accents_to_unicode(e.get("publisher", e.get("howpublished", "")))
        s = f"{auth}, <i>{title}</i>, {pub}, {year}."
    if doi:
        s += f' DOI: <a href="https://doi.org/{doi}">{doi}</a>.'
    return s


def convert_math(expr: str) -> str:
    """Clean, publication-grade HTML mathematical typesetting."""
    s = expr.strip()

    # Replace \frac{a}{b}
    frac_pat = re.compile(r"\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}")
    while frac_pat.search(s):
        s = frac_pat.sub(r'<span class="frac"><span class="num">\1</span><span class="den">\2</span></span>', s)

    # Replace \sqrt{...} (supports 2-level nested braces, e.g. \sqrt{\tau_{\mathrm{total}}})
    sqrt_pat = re.compile(r"\\sqrt\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}")
    while sqrt_pat.search(s):
        s = sqrt_pat.sub(r'√<span class="rad">\1</span>', s)

    # Replace \bar{...}
    s = re.sub(r"\\bar\{((?:[^{}]|\{[^{}]*\})*)\}", r'<span class="overbar">\1</span>', s)

    # Replace \text / \mathrm / \mathbf / \boldsymbol / \mathbb / \texttt
    def sub_cmd(txt: str, cmd: str, open_tag: str, close_tag: str) -> str:
        pat = re.compile(r"\\" + cmd + r"\{((?:[^{}]|\{[^{}]*\})*)\}")
        while pat.search(txt):
            txt = pat.sub(open_tag + r"\1" + close_tag, txt)
        return txt

    # Handle \text{--} / \text{-} cleanly first
    s = s.replace(r"\text{--}", "–").replace(r"\text{-}", "-")
    s = s.replace(r"\mathrm{--}", "–").replace(r"\mathrm{-}", "-")

    # Handle \xrightarrow{...} (supports 2-level nested braces, e.g. \xrightarrow{k_{\mathrm{cat}}})
    xra_pat = re.compile(r"\\xrightarrow\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}")
    while xra_pat.search(s):
        s = xra_pat.sub(r" →<sup>\1</sup> ", s)

    for cmd, ot, ct in [
        ("mathrm", '<span class="rm">', "</span>"),
        ("text", '<span class="rm">', "</span>"),
        ("mathbf", "<b>", "</b>"),
        ("boldsymbol", "<b>", "</b>"),
        ("mathbb", "<b>", "</b>"),
        ("texttt", "<code>", "</code>"),
    ]:
        s = sub_cmd(s, cmd, ot, ct)

    # Exact literal replacements (order matters: ~ -> &nbsp; BEFORE \sim -> ~, and ^{\top} BEFORE \top!)
    lit_map = [
        ("~", "&nbsp;"),
        (r"^\top", "<sup>T</sup>"),
        (r"^{\top}", "<sup>T</sup>"),
        (r"\|", " ‖ "),
        (r"\{", "&#123;"),
        (r"\}", "&#125;"),
        (r"\backslash", "\\"),
        (r"\%", "%"),
        (r"\partial", "∂"),
        (r"\Delta", "Δ"),
        (r"\Lambda", "Λ"),
        (r"\Sigma", "Σ"),
        (r"\alpha", "α"),
        (r"\beta", "β"),
        (r"\gamma", "γ"),
        (r"\theta", "θ"),
        (r"\lambda", "λ"),
        (r"\mu", "μ"),
        (r"\pi", "π"),
        (r"\rho", "ρ"),
        (r"\tau", "τ"),
        (r"\psi", "ψ"),
        (r"\circ", "°"),
        (r"\top", "<sup>T</sup>"),
        (r"\rightleftharpoons", " ⇌ "),
        (r"\leftrightarrow", " ↔ "),
        (r"\mapsto", " ↦ "),
        (r"\to", " → "),
        (r"\propto", " ∝ "),
        (r"\ge", " ≥ "),
        (r"\le", " ≤ "),
        (r"\approx", " ≈ "),
        (r"\neq", " ≠ "),
        (r"\times", "×"),
        (r"\pm", "±"),
        (r"\cdot", "·"),
        (r"\sim", "~"),
        (r"\in", " ∈ "),
        (r"\dots", "…"),
        (r"\min", "min"),
        (r"\max", "max"),
        (r"\log", "log"),
        (r"\qquad", "&emsp;&emsp;"),
        (r"\quad", "&emsp;"),
        (r"\;", "&thinsp;"),
        (r"\,", "&thinsp;"),
        (r"\left", ""),
        (r"\right", ""),
    ]
    for k, v in lit_map:
        s = s.replace(k, v)

    # Braced sub/sup (supports HTML tags inside braces!)
    for _ in range(3):
        s = re.sub(r"_\{([^{}]*)\}", r"<sub>\1</sub>", s)
        s = re.sub(r"\^\{([^{}]*)\}", r"<sup>\1</sup>", s)
    # Single-char sub/sup (do not touch inside HTML tags)
    s = re.sub(r"_([A-Za-z0-9])", r"<sub>\1</sub>", s)
    s = re.sub(r"\^([A-Za-z0-9°'∗*+-])", r"<sup>\1</sup>", s)
    # Convert ASCII minus in exponents/subscripts and clean thousands {,}
    s = s.replace("{,}", ",")
    s = s.replace("{", "").replace("}", "")
    return f'<span class="math">{s}</span>'


def render_document(tex_path: pathlib.Path, bib: dict[str, dict[str, str]], pdf_out: pathlib.Path, is_si: bool) -> None:
    raw = tex_path.read_text(encoding="utf-8")
    raw = re.sub(r"(?<!\\)%.*", "", raw)

    title_m = re.search(r"\\title\{([\s\S]*?)\}\s*\\author", raw)
    title_raw = title_m.group(1) if title_m else ""
    author_m = re.search(r"\\author\{([\s\S]*?)\}\s*\\date", raw)
    author_raw = author_m.group(1) if author_m else ""
    body_m = re.search(r"\\begin\{document\}([\s\S]*?)\\end\{document\}", raw)
    body = body_m.group(1) if body_m else raw

    # Pre-register citations in exact document reading order (unsrtnat style!)
    cite_order: list[str] = []
    cite_num: dict[str, int] = {}
    for cm in re.finditer(r"\\cite\{([^}]*)\}", body):
        for k in [x.strip() for x in cm.group(1).split(",") if x.strip()]:
            if k not in cite_num:
                cite_order.append(k)
                cite_num[k] = len(cite_order)

    def format_cite(keys_str: str) -> str:
        nums = sorted({cite_num[k.strip()] for k in keys_str.split(",") if k.strip() and k.strip() in cite_num})
        if not nums:
            return "[?]"
        ranges = []
        i = 0
        while i < len(nums):
            j = i
            while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
                j += 1
            if j - i >= 2:
                ranges.append(f"{nums[i]}–{nums[j]}")
            elif j == i + 1:
                ranges.append(f"{nums[i]},{nums[j]}")
            else:
                ranges.append(str(nums[i]))
            i = j + 1
        return f'<sup><a class="cite" href="#ref-{nums[0]}">[{",".join(ranges)}]</a></sup>'

    # Pre-scan labels in exact document order
    labels: dict[str, str] = {}
    sec_cnt = sub_cnt = fig_cnt = tab_cnt = 0
    pfx = "S" if is_si else ""
    last_num = ""
    for m in re.finditer(r"\\(section|subsection|begin\{figure\}|begin\{table\}|begin\{longtable\}|label)(\*?)\{?([^\}\n]*)\}?", body):
        tok, star, arg = m.group(1), m.group(2), m.group(3).strip()
        if tok == "section" and not star:
            sec_cnt += 1
            sub_cnt = 0
            last_num = f"{pfx}{sec_cnt}"
        elif tok == "subsection" and not star:
            sub_cnt += 1
            last_num = f"{pfx}{sec_cnt}.{sub_cnt}"
        elif tok == "begin{figure}":
            fig_cnt += 1
            last_num = f"{pfx}{fig_cnt}"
        elif tok in ("begin{table}", "begin{longtable}"):
            tab_cnt += 1
            last_num = f"{pfx}{tab_cnt}"
        elif tok == "label":
            labels[arg] = last_num

    def inline(txt: str) -> str:
        txt = re.sub(r"\\label\{[^}]*\}", "", txt)
        txt = re.sub(r"\\vspace\{[^}]*\}", "", txt)
        # Protect inline math first
        math_slots: list[str] = []
        def hold_math(m):
            math_slots.append(convert_math(m.group(1)))
            return f"@@MATH{len(math_slots)-1}@@"
        txt = re.sub(r"\$([^$]+)\$", hold_math, txt)

        # Links / urls / cites / refs
        txt = re.sub(r"\\href\{([^}]*)\}\{([^}]*)\}", r'<a href="\1">\2</a>', txt)
        txt = re.sub(r"\\url\{([^}]*)\}", r'<a href="\1">\1</a>', txt)
        txt = re.sub(r"\\cite\{([^}]*)\}", lambda m: format_cite(m.group(1)), txt)
        txt = re.sub(r"\\ref\{([^}]*)\}", lambda m: labels.get(m.group(1).strip(), "??"), txt)

        # Text formatting (supports nested braces up to 5 levels)
        for _ in range(5):
            txt = re.sub(r"\\texttt\{([^{}]*)\}", r"<code>\1</code>", txt)
            txt = re.sub(r"\\textbf\{([^{}]*)\}", r"<b>\1</b>", txt)
            txt = re.sub(r"\\textit\{([^{}]*)\}", r"<i>\1</i>", txt)
            txt = re.sub(r"\\emph\{([^{}]*)\}", r"<i>\1</i>", txt)
            txt = re.sub(r"\\large\s*", "", txt)
            txt = re.sub(r"\\small\s*", "", txt)

        txt = tex_accents_to_unicode(txt)
        txt = txt.replace(r"\\", "<br>")
        txt = re.sub(r"\\noindent\s*", "", txt)
        txt = re.sub(r"\\ ", " ", txt)

        for idx, mh in enumerate(math_slots):
            txt = txt.replace(f"@@MATH{idx}@@", mh)
        return txt

    body = body.replace(r"\maketitle", "").replace(r"\tableofcontents", "")
    body = re.sub(r"\\vspace\{[^}]*\}", "", body)
    body = re.sub(r"\\bibliographystyle\{[^}]*\}", "", body)
    body = re.sub(r"\\bibliography\{[^}]*\}", "", body)

    # Extract abstract
    abs_html = ""
    abs_m = re.search(r"\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}", body)
    if abs_m:
        abs_html = f'<div class="abstract"><div class="abs-title">Abstract</div><p>{inline(abs_m.group(1).strip())}</p></div>'
        body = body[: abs_m.start()] + body[abs_m.end() :]

    # Display equations
    eq_cnt = 0
    def rep_eq(m):
        nonlocal eq_cnt
        eq_cnt += 1
        return f'\n<div class="eq-row"><div class="eq-body">{convert_math(m.group(1))}</div><div class="eq-num">({pfx}{eq_cnt})</div></div>\n'
    body = re.sub(r"\\begin\{equation\}([\s\S]*?)\\end\{equation\}", rep_eq, body)

    # Verbatim code blocks
    body = re.sub(
        r"\\begin\{verbatim\}([\s\S]*?)\\end\{verbatim\}",
        lambda m: f'\n<pre class="code-block">{html.escape(m.group(1).strip())}</pre>\n',
        body,
    )

    # Figures (embedded 300-DPI PNG)
    f_idx = 0
    def rep_fig(m):
        nonlocal f_idx
        f_idx += 1
        blk = m.group(1)
        img_m = re.search(r"\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}", blk)
        cap_m = re.search(r"\\caption\{([\s\S]*?)\}\s*(?:\\label|\\end|$)", blk)
        img_name = img_m.group(1).strip() if img_m else ""
        img_path = FIG_DIR / img_name
        b64 = base64.b64encode(img_path.read_bytes()).decode("ascii") if img_path.exists() else ""
        cap = inline(cap_m.group(1).strip()) if cap_m else ""
        return (
            f'\n<figure class="pub-fig">'
            f'<img src="data:image/png;base64,{b64}" alt="Figure {pfx}{f_idx}">'
            f'<figcaption><b>Fig. {pfx}{f_idx}</b>&ensp;{cap}</figcaption>'
            f'</figure>\n'
        )
    body = re.sub(r"\\begin\{figure\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{figure\}", rep_fig, body)

    # Tables AND longtables in ONE pass in exact document order!
    t_idx = 0
    def parse_table_rows(tab_inner: str) -> str:
        tab_inner = re.sub(r"\\endfirsthead[\s\S]*?\\endfoot", "", tab_inner)
        tab_inner = re.sub(r"\\toprule|\\midrule|\\bottomrule", "@@RULE@@", tab_inner)
        raw_rows = re.split(r"\\\\(?:\[[^\]]*\])?", tab_inner)
        html_rows = []
        is_header = True
        for rr in raw_rows:
            rr = rr.strip()
            if not rr:
                continue
            has_rule = "@@RULE@@" in rr
            rr_clean = rr.replace("@@RULE@@", "").strip()
            if not rr_clean:
                continue
            if has_rule and html_rows:
                is_header = False
            mc_m = re.search(r"\\multicolumn\{(\d+)\}\{(?:[^{}]|\{[^{}]*\})*\}\{([\s\S]*)\}\s*$", rr_clean)
            if mc_m:
                span = int(mc_m.group(1))
                content = inline(mc_m.group(2))
                html_rows.append(f'<tr class="subhdr"><td colspan="{span}">{content}</td></tr>')
                continue
            cells = [c.strip() for c in re.split(r"(?<!\\)&", rr_clean)]
            tag = "th" if is_header and not html_rows else "td"
            row_cls = ' class="midrule-top"' if (has_rule and html_rows) else ""
            tds = "".join(f"<{tag}>{inline(c)}</{tag}>" for c in cells)
            html_rows.append(f"<tr{row_cls}>{tds}</tr>")
            if tag == "th":
                is_header = False
        return "\n".join(html_rows)

    def rep_any_table(m):
        nonlocal t_idx
        t_idx += 1
        kind = m.group(1)
        blk = m.group(2)
        if kind == "table":
            cap_m = re.search(r"\\caption\{([\s\S]*?)\}\s*(?:\\label|\\footnotesize|\\begin)", blk)
            cap = inline(cap_m.group(1).strip()) if cap_m else ""
            # Match balanced brace column spec like {@{}lrrccc@{}}
            tab_m = re.search(r"\\begin\{tabular\}\{(?:[^{}]|\{[^{}]*\})*\}([\s\S]*?)\\end\{tabular\}", blk)
            inner = tab_m.group(1) if tab_m else blk
            rows_html = parse_table_rows(inner)
            cls = "pub-table"
        else:
            # Strip leading balanced brace col spec of longtable
            blk_stripped = re.sub(r"^\s*\{(?:[^{}]|\{[^{}]*\})*\}", "", blk, count=1)
            cap_m = re.search(r"\\caption\{([\s\S]*?)\}\s*\\label\{[^}]*\}\s*\\\\", blk_stripped)
            cap = inline(cap_m.group(1).strip()) if cap_m else ""
            inner = blk_stripped[cap_m.end():] if cap_m else blk_stripped
            rows_html = parse_table_rows(inner)
            cls = "pub-table long-tab"
        return (
            f'\n<div class="{cls}">'
            f'<div class="tab-cap"><b>Table {pfx}{t_idx}</b>&ensp;{cap}</div>'
            f'<table><tbody>{rows_html}</tbody></table>'
            f'</div>\n'
        )

    body = re.sub(
        r"\\begin\{(table|longtable)\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{\1\}",
        rep_any_table,
        body,
    )

    # Lists
    def rep_list(m):
        kind = "ol" if m.group(1) == "enumerate" else "ul"
        items = [x.strip() for x in re.split(r"\\item\s+", m.group(2)) if x.strip()]
        lis = "".join(f"<li>{inline(it)}</li>" for it in items)
        return f"\n<{kind}>{lis}</{kind}>\n"
    body = re.sub(r"\\begin\{(enumerate|itemize)\}([\s\S]*?)\\end\{\1\}", rep_list, body)

    # Sections and subsections (balanced nested braces up to 2 levels)
    s_cur = ss_cur = 0
    def rep_sec(m):
        nonlocal s_cur, ss_cur
        kind, star, raw_t = m.group(1), m.group(2) == "*", m.group(3)
        title = inline(raw_t)
        if kind == "section":
            if star:
                return f'\n<h2 class="unnumbered">{title}</h2>\n'
            s_cur += 1
            ss_cur = 0
            return f'\n<h2><span class="sec-num">{pfx}{s_cur}</span> {title}</h2>\n'
        else:
            if star:
                return f'\n<h3 class="unnumbered">{title}</h3>\n'
            ss_cur += 1
            return f'\n<h3><span class="sec-num">{pfx}{s_cur}.{ss_cur}</span> {title}</h3>\n'
    body = re.sub(r"\\(section|subsection)(\*?)\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}", rep_sec, body)

    # Paragraphs
    blocks = re.split(r"\n\s*\n", body)
    out_blocks = []
    block_tags = ("<h2", "<h3", "<figure", '<div class="pub-table', '<div class="eq-row', "<ol>", "<ul>", "<pre ")
    for blk in blocks:
        b = blk.strip()
        if not b:
            continue
        if b.startswith(block_tags):
            out_blocks.append(b)
        else:
            out_blocks.append(f"<p>{inline(b)}</p>")

    # Bibliography
    bib_items = []
    missing_cites = []
    for i, key in enumerate(cite_order, 1):
        if key not in bib:
            missing_cites.append(key)
            bib_items.append(f'<li id="ref-{i}"><b>MISSING BIB ENTRY: {key}</b></li>')
        else:
            bib_items.append(f'<li id="ref-{i}">{format_bib_entry(bib[key])}</li>')
    bib_html = (
        '<h2 class="unnumbered">References</h2>'
        '<ol class="refs">' + "\n".join(bib_items) + "</ol>"
    ) if bib_items else ""

    header_badge = "ELECTRONIC SUPPORTING INFORMATION · DIGITAL DISCOVERY" if is_si else "PAPER · SUBMITTED TO DIGITAL DISCOVERY (RSC)"
    title_html = inline(title_raw.replace(r"\\[6pt]", "<br>"))
    author_html = inline(author_raw.replace(r"\\[6pt]", "<br>").replace(r"\\[4pt]", "<br>"))

    full_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{html.escape(pdf_out.stem)}</title>
<style>
  @page {{
    size: A4;
    margin: 18mm 16mm 18mm 16mm;
    @top-right {{
      content: "ElectroSim · {'Supporting Information' if is_si else 'Digital Discovery Manuscript'}";
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 7.4pt;
      color: #64748b;
    }}
    @bottom-center {{
      content: "Page " counter(page) " of " counter(pages);
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 7.4pt;
      color: #64748b;
    }}
  }}
  @page :first {{
    @top-right {{ content: none; }}
  }}
  body {{
    font-family: 'Georgia', 'Times New Roman', serif;
    font-size: 9.6pt;
    line-height: 1.45;
    color: #0f172a;
    margin: 0;
  }}
  .journal-bar {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 7.8pt;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #0f766e;
    border-bottom: 2px solid #0f766e;
    padding-bottom: 4px;
    margin-bottom: 12px;
  }}
  h1.paper-title {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 14.8pt;
    line-height: 1.26;
    font-weight: 700;
    color: #0f172a;
    margin: 0 0 8px 0;
  }}
  .authors {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 9.0pt;
    line-height: 1.4;
    color: #334155;
    margin-bottom: 13px;
  }}
  .abstract {{
    background: #f8fafc;
    border-left: 3.5px solid #1d4ed8;
    padding: 9px 13px;
    margin: 0 0 14px 0;
    font-size: 8.9pt;
    line-height: 1.42;
  }}
  .abs-title {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-weight: 700;
    font-size: 8.8pt;
    color: #1d4ed8;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 4px;
  }}
  .abstract p {{ margin: 0; text-align: justify; }}
  h2 {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 11.2pt;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 2px;
    margin: 15px 0 6px 0;
    page-break-after: avoid;
  }}
  h2 .sec-num {{ color: #1d4ed8; margin-right: 4px; }}
  h3 {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 9.9pt;
    font-weight: 700;
    color: #1e293b;
    margin: 10px 0 4px 0;
    page-break-after: avoid;
  }}
  h3 .sec-num {{ color: #0f766e; margin-right: 3px; }}
  p {{ margin: 0 0 6.5px 0; text-align: justify; }}
  ol, ul {{ margin: 4px 0 8px 0; padding-left: 19px; }}
  li {{ margin-bottom: 3.5px; text-align: justify; }}
  code {{
    font-family: 'Consolas', 'Courier New', monospace;
    font-size: 8.2pt;
    background: #f1f5f9;
    padding: 0.5px 3px;
    border-radius: 2px;
    color: #0f172a;
  }}
  pre.code-block {{
    font-family: 'Consolas', 'Courier New', monospace;
    font-size: 7.6pt;
    line-height: 1.38;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 4px;
    padding: 8px 10px;
    white-space: pre-wrap;
    page-break-inside: avoid;
  }}
  a {{ color: #1d4ed8; text-decoration: none; }}
  a.cite {{ font-family: 'Segoe UI', Arial, sans-serif; font-size: 7.0pt; font-weight: 600; }}
  .math {{ font-family: 'Cambria Math', 'Georgia', serif; }}
  .math .rm {{ font-style: normal; }}
  .overbar {{ text-decoration: overline; }}
  .frac {{ display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; font-size: 0.84em; margin: 0 2px; line-height: 1.1; }}
  .frac .num {{ border-bottom: 0.9px solid #0f172a; padding: 0 2px; }}
  .frac .den {{ padding: 0 2px; }}
  .rad {{ border-top: 0.9px solid #0f172a; padding: 0 1px; }}
  .eq-row {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 8px 0;
    padding: 3px 8px;
    page-break-inside: avoid;
  }}
  .eq-body {{ flex: 1; text-align: center; font-size: 10.0pt; }}
  .eq-num {{ font-size: 9.0pt; color: #334155; }}
  figure.pub-fig {{
    margin: 11px 0 13px 0;
    text-align: center;
    page-break-inside: avoid;
  }}
  figure.pub-fig img {{
    max-width: 100%;
    height: auto;
    border: 0.5px solid #e2e8f0;
  }}
  figure.pub-fig figcaption {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 8.1pt;
    line-height: 1.37;
    color: #334155;
    text-align: justify;
    margin-top: 5px;
  }}
  .pub-table {{
    margin: 10px 0 13px 0;
    page-break-inside: avoid;
  }}
  .pub-table.long-tab {{
    page-break-inside: auto;
  }}
  .tab-cap {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 8.2pt;
    line-height: 1.35;
    color: #0f172a;
    margin-bottom: 4px;
    text-align: left;
  }}
  table {{
    width: 100%;
    border-collapse: collapse;
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 7.5pt;
    line-height: 1.32;
    border-top: 1.5px solid #0f172a;
    border-bottom: 1.5px solid #0f172a;
  }}
  th {{
    background: #f1f5f9;
    font-weight: 700;
    text-align: left;
    padding: 4px 5px;
    border-bottom: 1px solid #475569;
  }}
  td {{
    padding: 3px 5px;
    border-bottom: 0.4px solid #e2e8f0;
    vertical-align: top;
  }}
  tr.subhdr {{ page-break-after: avoid; break-after: avoid; }}
  tr.subhdr td {{
    background: #f8fafc;
    font-weight: 600;
    color: #1e293b;
    padding-top: 4.5px;
    border-top: 0.8px solid #94a3b8;
  }}
  tr.midrule-top td {{
    border-top: 1px solid #475569;
  }}
  ol.refs {{
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 7.6pt;
    line-height: 1.37;
    padding-left: 22px;
    color: #1e293b;
  }}
  ol.refs li {{ margin-bottom: 2.8px; text-align: left; }}
</style>
</head>
<body>
  <div class="journal-bar">{header_badge}</div>
  <h1 class="paper-title">{title_html}</h1>
  <div class="authors">{author_html}</div>
  {abs_html}
  {"".join(out_blocks)}
  {bib_html}
</body>
</html>"""

    # Sanity audit
    body_no_pre = re.sub(r"<pre[\s\S]*?</pre>", "", full_html)
    leaked_tex = sorted(set(re.findall(r"\\[a-zA-Z]{2,}", body_no_pre)))
    leaked_html = full_html.count("‖ &lt;") + full_html.count("‖ <")
    leaked_colspec = len(re.findall(r"@\}", body_no_pre))
    em_dash_cnt = full_html.count("\u2014")
    abs_words = 0
    if abs_html:
        abs_plain = re.sub(r"<[^>]+>", "", abs_html)
        abs_plain = re.sub(r"&[a-z]+;", " ", abs_plain)
        abs_plain = re.sub(r"^Abstract\s*", "", abs_plain.strip())
        abs_words = len(abs_plain.split())
    print(f"[{pdf_out.name}] cites={len(cite_order)} missing={missing_cites} unresolved_refs={full_html.count('??')} leaked_tex={leaked_tex} leaked_colspec={leaked_colspec} leaked_pipe={leaked_html} em_dashes={em_dash_cnt} abs_words={abs_words}")

    html_tmp = MAN_DIR / f"{pdf_out.stem}.html"
    html_tmp.write_text(full_html, encoding="utf-8")

    cmd = [
        str(CHROME),
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        f"--print-to-pdf={pdf_out}",
        "--no-pdf-header-footer",
        html_tmp.as_uri(),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if res.returncode != 0 or not pdf_out.exists():
        print("CHROME ERR:", res.stderr)
        sys.exit(1)
    html_tmp.unlink(missing_ok=True)
    print(f"Rendered {pdf_out} ({pdf_out.stat().st_size / 1024:.1f} KB)")


def main() -> None:
    bib = parse_bib(MAN_DIR / "references.bib")
    print(f"Parsed {len(bib)} BibTeX entries from references.bib")
    render_document(
        MAN_DIR / "manuscript.tex",
        bib,
        MAN_DIR / "ElectroSim_Manuscript_DigitalDiscovery.pdf",
        is_si=False,
    )
    render_document(
        MAN_DIR / "supporting_information.tex",
        bib,
        MAN_DIR / "ElectroSim_Supporting_Information.pdf",
        is_si=True,
    )


if __name__ == "__main__":
    main()
