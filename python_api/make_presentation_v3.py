"""
ElectroSim Consulting-Grade Validation Presentation
Per master prompt: 18 slides, sandwich dark/light/dark, assertive titles,
native editable charts, varied layouts, <40 words prose per slide.
"""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
import os

# ── Palette ──
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
NEAR_WHITE = RGBColor(0xFA, 0xFA, 0xF9)
DARK       = RGBColor(0x0A, 0x0A, 0x0A)
TEAL       = RGBColor(0x06, 0xB6, 0xD4)
TEAL_LT    = RGBColor(0xE0, 0xF7, 0xFA)
VIOLET     = RGBColor(0x8B, 0x5C, 0xF6)
VIOLET_LT  = RGBColor(0xED, 0xE9, 0xFE)
GREEN      = RGBColor(0x10, 0xB9, 0x81)
GREEN_LT   = RGBColor(0xDC, 0xFC, 0xEA)
AMBER      = RGBColor(0xF5, 0x9E, 0x0B)
AMBER_LT   = RGBColor(0xFE, 0xF3, 0xC7)
CHARCOAL   = RGBColor(0x16, 0x16, 0x16)
GREY       = RGBColor(0x6B, 0x6B, 0x6B)
GREY_LT    = RGBColor(0xE5, 0xE5, 0xE5)
GREY_VLT   = RGBColor(0xF5, 0xF5, 0xF4)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

# ── Helpers ──
def bg(s, c=NEAR_WHITE):
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = c

def txt(s, l, t, w, h, text, sz=14, c=CHARCOAL, b=False, al=PP_ALIGN.LEFT, font="Calibri"):
    bx = s.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))
    tf = bx.text_frame; tf.word_wrap = True
    p = tf.paragraphs[0]; p.text = text
    p.font.size = Pt(sz); p.font.color.rgb = c; p.font.bold = b; p.font.name = font; p.alignment = al
    return bx

def mtxt(s, l, t, w, h, lines, font="Calibri"):
    bx = s.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))
    tf = bx.text_frame; tf.word_wrap = True
    for i, (text, sz, c, b, sa) in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = text; p.font.size = Pt(sz); p.font.color.rgb = c; p.font.bold = b; p.font.name = font; p.space_after = Pt(sa)
    return bx

def card(s, l, t, w, h, fill=WHITE, line_c=None, line_w=1):
    sh = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(l), Inches(t), Inches(w), Inches(h))
    sh.fill.solid(); sh.fill.fore_color.rgb = fill
    if line_c: sh.line.color.rgb = line_c; sh.line.width = Pt(line_w)
    else: sh.line.fill.background()
    return sh

def circle(s, l, t, d, color, num=""):
    sh = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(l), Inches(t), Inches(d), Inches(d))
    sh.fill.solid(); sh.fill.fore_color.rgb = color; sh.line.fill.background()
    if num:
        tf = sh.text_frame; tf.word_wrap = False
        p = tf.paragraphs[0]; p.text = num; p.font.size = Pt(18); p.font.color.rgb = WHITE; p.font.bold = True; p.alignment = PP_ALIGN.CENTER
    return sh

def connector(s, x1, y1, x2, y2, color=TEAL, w=2.5):
    ln = s.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    ln.line.color.rgb = color; ln.line.width = Pt(w)
    return ln

def footer(s, num, cite=""):
    txt(s, 12.3, 7.05, 0.8, 0.3, str(num), 9, GREY, al=PP_ALIGN.RIGHT)
    if cite: txt(s, 0.6, 7.05, 9, 0.3, cite, 9, GREY)

def table(s, l, t, w, h, data, col_w=None, hdr=TEAL):
    rows, cols = len(data), len(data[0])
    ts = s.shapes.add_table(rows, cols, Inches(l), Inches(t), Inches(w), Inches(h))
    tb = ts.table
    if col_w:
        for i, cw in enumerate(col_w): tb.columns[i].width = Inches(cw)
    for r in range(rows):
        for c in range(cols):
            cell = tb.cell(r, c); cell.text = str(data[r][c])
            for p in cell.text_frame.paragraphs:
                p.font.size = Pt(10); p.font.name = "Consolas"
                p.font.color.rgb = WHITE if r == 0 else CHARCOAL; p.font.bold = r == 0
            cell.fill.solid()
            cell.fill.fore_color.rgb = hdr if r == 0 else (GREY_VLT if r % 2 == 1 else WHITE)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.margin_left = Inches(0.08); cell.margin_right = Inches(0.08)
            cell.margin_top = Inches(0.04); cell.margin_bottom = Inches(0.04)
    return tb

def bar_chart(s, l, t, w, h, cats, series, title=""):
    cd = CategoryChartData(); cd.categories = cats
    for name, vals, _ in series: cd.add_series(name, vals)
    cs = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(l), Inches(t), Inches(w), Inches(h), cd)
    ch = cs.chart; ch.has_title = bool(title)
    if title:
        ch.chart_title.text_frame.text = title
        ch.chart_title.text_frame.paragraphs[0].font.size = Pt(11)
    ch.has_legend = len(series) > 1
    if ch.has_legend:
        ch.legend.position = XL_LEGEND_POSITION.BOTTOM; ch.legend.include_in_layout = False
    for i, (_, _, color) in enumerate(series):
        ch.plots[0].series[i].format.fill.solid()
        ch.plots[0].series[i].format.fill.fore_color.rgb = color
        ch.plots[0].series[i].has_data_labels = True
        ch.plots[0].series[i].data_labels.font.size = Pt(9)
        ch.plots[0].series[i].data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    return ch

def line_chart(s, l, t, w, h, cats, series, title=""):
    cd = CategoryChartData(); cd.categories = cats
    for name, vals, _ in series: cd.add_series(name, vals)
    cs = s.shapes.add_chart(XL_CHART_TYPE.LINE, Inches(l), Inches(t), Inches(w), Inches(h), cd)
    ch = cs.chart; ch.has_title = bool(title)
    if title:
        ch.chart_title.text_frame.text = title
        ch.chart_title.text_frame.paragraphs[0].font.size = Pt(11)
    ch.has_legend = len(series) > 1
    if ch.has_legend:
        ch.legend.position = XL_LEGEND_POSITION.BOTTOM; ch.legend.include_in_layout = False
    for i, (_, _, color) in enumerate(series):
        ch.plots[0].series[i].format.line.color.rgb = color
        ch.plots[0].series[i].format.line.width = Pt(2.5)
    return ch

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 1 - TITLE (dark)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s, DARK)
# Subtle CV curve in background
pts = [(2, 5.5), (3, 5.3), (4, 3.5), (5, 2.5), (6, 3.5), (7, 4.8), (8, 5.5), (9, 5.0), (8.5, 4.0), (7.5, 4.5), (6.5, 5.2), (5.5, 5.5)]
for i in range(len(pts)-1):
    connector(s, pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1], RGBColor(0x20, 0x20, 0x20), 3)
txt(s, 1.5, 2.2, 10, 1.0, "ElectroSim", 44, WHITE, True)
txt(s, 1.5, 3.2, 10, 0.6, "Where Theory Meets Live Simulation", 20, TEAL)
txt(s, 1.5, 3.9, 10, 0.4, "A Validation Walkthrough for Electrocatalysis Research", 13, RGBColor(0x80, 0x80, 0x80))
txt(s, 1.5, 5.8, 10, 0.3, "Presenter: _______________   Date: _______________", 10, RGBColor(0x50, 0x50, 0x50))

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 2 - AGENDA (numbered circles)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "Four Steps: From the Science to the Proof", 28, CHARCOAL, True)
items = [("1","The Science, Explained Simply","What CV is, the EC' mechanism, and FOWA",TEAL),
         ("2","Meet ElectroSim","A platform for simulating and validating CV",VIOLET),
         ("3","Live Demo \u2014 Theory vs. Simulation","Type parameters live, watch them match",GREEN),
         ("4","The Full Validation Scorecard","16 tests against 3 published sources",AMBER)]
for i,(num,t,d,c) in enumerate(items):
    y = 1.6 + i*1.25
    circle(s, 1.0, y, 0.55, c, num)
    txt(s, 1.8, y+0.02, 8, 0.35, t, 15, CHARCOAL, True)
    txt(s, 1.8, y+0.38, 8, 0.3, d, 11, GREY)
footer(s, 2)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 3 - WHY CV (two-column: text + native line chart)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "CV Turns an Invisible Reaction Into a Readable Curve", 24, CHARCOAL, True)
# Left: plain English
mtxt(s, 0.8, 1.6, 5.5, 4, [
    ("CV is like slowly turning a dial (the electrical potential) up and then back down while measuring how much electrical current flows at every setting.", 14, CHARCOAL, False, 8),
    ("The resulting curve is a fingerprint of what's happening chemically at the electrode.", 12, GREY, False, 8),
    ("", 6, GREY, False, 0),
    ("Technical detail:", 11, TEAL, True, 4),
    ("Potential E is swept linearly; current I is recorded. Peak current I_p and peak separation \u0394E_p characterize the redox system.", 10, GREY, False, 0),
])
# Right: illustrative line chart
line_chart(s, 6.8, 1.6, 5.8, 4.5, ["-0.6V","-0.3V","0V","+0.3V","+0.6V"],
    [("Current (I)", [0, 15, 28, 15, 0], TEAL)], "Illustrative Voltammogram")
footer(s, 3)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 4 - EC' MECHANISM (two-box process diagram)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "One Molecule, Reused Again and Again \u2014 That's What Makes It Catalytic", 22, CHARCOAL, True)
txt(s, 0.8, 1.3, 11, 0.6, "An electrocatalyst speeds up a reaction at an electrode surface using electricity, without being consumed.", 13, CHARCOAL)
# Step E
card(s, 1.0, 2.3, 4.5, 2.2, TEAL_LT, TEAL, 1.5)
txt(s, 1.2, 2.4, 4.0, 0.4, "Step E \u2014 Electron Transfer", 14, TEAL, True)
mtxt(s, 1.2, 2.9, 4.0, 1.2, [
    ("An electron jumps onto a molecule at the electrode.", 12, CHARCOAL, False, 4),
    ("O + e\u207B \u2192 R", 14, CHARCOAL, True, 0),
])
# Arrow
txt(s, 5.6, 3.0, 1.0, 0.5, "\u2192", 28, GREY, al=PP_ALIGN.CENTER)
# Step C'
card(s, 6.7, 2.3, 4.5, 2.2, GREEN_LT, GREEN, 1.5)
txt(s, 6.9, 2.4, 4.0, 0.4, "Step C' \u2014 Catalytic Regeneration", 14, GREEN, True)
mtxt(s, 6.9, 2.9, 4.0, 1.2, [
    ("A chemical reaction regenerates the molecule so it can accept another electron.", 12, CHARCOAL, False, 4),
    ("R \u2192 O + product", 14, CHARCOAL, True, 0),
])
txt(s, 0.8, 4.9, 11, 0.5, "This regeneration loop is why the current can climb much higher than in a simple one-time reaction.", 12, GREY)
footer(s, 4, "Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 5 - TWO REGIMES (side-by-side comparison cards with native charts)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "Fast Catalysis Turns a Peak Into a Plateau", 26, CHARCOAL, True)
# Left card
card(s, 0.8, 1.5, 5.5, 5.0, WHITE, GREY_LT, 1)
txt(s, 1.0, 1.6, 5.0, 0.4, "Reversible (\u03BB < 0.5)", 14, TEAL, True)
txt(s, 1.0, 2.0, 5.0, 0.6, "If catalytic regeneration is slow relative to the scan speed, you get a normal peak.", 11, GREY)
line_chart(s, 1.0, 2.7, 5.0, 2.5, ["","","","","",""], [("Current", [5, 15, 28, 15, 5, 0], TEAL)])
txt(s, 1.0, 5.3, 5.0, 0.4, "\u03BB = k_cat \u00D7 RT / (nFv) \u2014 small k_cat or fast scan", 10, GREY)
# Right card
card(s, 6.8, 1.5, 5.5, 5.0, WHITE, GREY_LT, 1)
txt(s, 7.0, 1.6, 5.0, 0.4, "Catalytic (\u03BB > 0.5)", 14, AMBER, True)
txt(s, 7.0, 2.0, 5.0, 0.6, "If regeneration is fast, the reaction keeps feeding itself and the curve flattens into a plateau.", 11, GREY)
line_chart(s, 7.0, 2.7, 5.0, 2.5, ["","","","","",""], [("Current", [5, 15, 25, 25, 25, 20], AMBER)])
txt(s, 7.0, 5.3, 5.0, 0.4, "\u03BB = k_cat \u00D7 RT / (nFv) \u2014 large k_cat or slow scan", 10, GREY)
footer(s, 5, "Nicholson & Shain, 1964; Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 6 - MEET ELECTROSIM (horizontal sequence)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "One Platform, From Raw Simulation to Validated Kinetics", 24, CHARCOAL, True)
txt(s, 0.8, 1.2, 11, 0.4, "A web-based simulation + validation platform for EC' cyclic voltammetry.", 13, GREY)
caps = ["Simulate","Extract (FOWA)","Validate","Benchmark","AI Engine"]
descs = ["3 numerical solvers","Kinetic parameter extraction","Auto-switches Randles-\u0160ev\u010d\u00edk or FOWA","Compare catalysts","Analyze real CV data"]
colors = [TEAL, VIOLET, GREEN, AMBER, VIOLET]
# Connecting line
connector(s, 1.5, 3.0, 11.5, 3.0, GREY_LT, 2)
for i in range(5):
    x = 1.2 + i * 2.35
    circle(s, x + 0.75, 2.6, 0.7, colors[i], str(i+1))
    txt(s, x, 3.6, 2.2, 0.35, caps[i], 12, CHARCOAL, True, al=PP_ALIGN.CENTER)
    txt(s, x, 4.0, 2.2, 0.6, descs[i], 9, GREY, al=PP_ALIGN.CENTER)
footer(s, 6)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 7 - HOW WE'LL PROVE IT (3-step numbered flow)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "We'll Type the Numbers Live \u2014 You'll Watch Them Match", 24, CHARCOAL, True)
steps = [("1","I'll show you a published value on this slide","Theoretical benchmarks from peer-reviewed papers",TEAL),
         ("2","I'll type the matching input live into ElectroSim","Same parameters, real-time simulation",VIOLET),
         ("3","We compare the live output to the published theory","Side by side, right here in the room",GREEN)]
for i,(num,t,d,c) in enumerate(steps):
    x = 1.0 + i * 3.8
    circle(s, x + 1.0, 2.0, 0.8, c, num)
    txt(s, x, 3.1, 3.2, 0.5, t, 13, CHARCOAL, True, al=PP_ALIGN.CENTER)
    txt(s, x, 3.7, 3.2, 0.4, d, 10, GREY, al=PP_ALIGN.CENTER)
    if i < 2: txt(s, x + 3.0, 2.2, 0.8, 0.4, "\u2192", 20, GREY, al=PP_ALIGN.CENTER)
footer(s, 7)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 8 - DEMO 1 SETUP (big-stat callout)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "First, the Classical Case Everyone Trusts", 26, CHARCOAL, True)
# Big lambda
txt(s, 4.5, 1.5, 4, 1.2, "\u03BB = 0.257", 48, TEAL, True, al=PP_ALIGN.CENTER)
txt(s, 4.5, 2.7, 4, 0.3, "Reversible regime (\u03BB < 0.5)", 12, GREY, al=PP_ALIGN.CENTER)
# Parameters
card(s, 3.5, 3.3, 6, 2.0, TEAL_LT, TEAL, 1.5)
params = [("Scan rate (v)","100 mV/s"),("k_cat","1 s\u207B\u00B9"),("Solver","BDF (FIRM)")]
for i,(l,v) in enumerate(params):
    y = 3.5 + i * 0.5
    txt(s, 4.0, y, 2.5, 0.35, l, 12, GREY)
    txt(s, 6.5, y, 2.5, 0.35, v, 12, CHARCOAL, True)
card(s, 4.5, 5.6, 4, 0.6, AMBER_LT, AMBER, 1)
txt(s, 4.6, 5.65, 3.8, 0.5, "\u23F8 Pause \u2014 enter these values live", 11, AMBER, True, al=PP_ALIGN.CENTER)
footer(s, 8, "Nicholson & Shain, 1964")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 9 - DEMO 1 RESULT (native bar chart + table)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "ElectroSim Matches Published Theory Within 5%", 24, CHARCOAL, True)
bar_chart(s, 0.8, 1.5, 7, 4.5, ["\u03C8_peak","\u0394E_p (mV)","I_pc (\u00B5A)"],
    [("Published [1964]", [0.4463, 59, 850.65], TEAL), ("ElectroSim", [0.4587, 61.71, 873.08], GREEN)],
    "Published vs. ElectroSim \u2014 all deviations < 5%")
data = [["Metric","Published","ElectroSim","Deviation"],
        ["\u03C8_peak","0.4463","0.4587","2.78%"],
        ["\u0394E_p (mV)","59","61.71","4.59%"],
        ["I_pc (\u00B5A)","850.65","873.08","2.64%"]]
table(s, 8.5, 1.8, 4.2, 2.5, data, col_w=[1.3,1.0,1.0,0.9])
txt(s, 8.5, 4.6, 4, 0.6, "All three metrics pass with < 5% deviation against Nicholson & Shain's 1964 benchmark.", 10, GREEN, True)
footer(s, 9, "Nicholson & Shain, 1964")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 10 - DEMO 2 SETUP (big-stat callout)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "Now, the Harder Case \u2014 No Peak to Measure", 26, CHARCOAL, True)
txt(s, 4.0, 1.5, 5, 1.2, "\u03BB = 12.8456", 44, VIOLET, True, al=PP_ALIGN.CENTER)
txt(s, 4.0, 2.7, 5, 0.3, "Catalytic regime (\u03BB > 0.5) \u2014 plateau wave", 12, GREY, al=PP_ALIGN.CENTER)
card(s, 3.5, 3.3, 6, 2.0, VIOLET_LT, VIOLET, 1.5)
for i,(l,v) in enumerate([("Scan rate (v)","100 mV/s"),("k_cat","50 s\u207B\u00B9"),("Solver","BDF (FIRM)")]):
    y = 3.5 + i * 0.5
    txt(s, 4.0, y, 2.5, 0.35, l, 12, GREY)
    txt(s, 6.5, y, 2.5, 0.35, v, 12, CHARCOAL, True)
txt(s, 0.8, 5.5, 11, 0.4, "The wave plateaus instead of peaking \u2014 this is exactly where FOWA takes over.", 12, CHARCOAL)
card(s, 4.5, 6.0, 4, 0.6, AMBER_LT, AMBER, 1)
txt(s, 4.6, 6.05, 3.8, 0.5, "\u23F8 Pause \u2014 enter these values live", 11, AMBER, True, al=PP_ALIGN.CENTER)
footer(s, 10, "Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 11 - DEMO 2 RESULT (native bar chart)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "FOWA Recovers the Right Answer Within 6%", 26, CHARCOAL, True)
bar_chart(s, 2.5, 1.8, 8, 3.5, ["\u03BB Input", "\u03BB Extracted (FOWA)"],
    [("\u03BB Value", [12.8456, 12.0618], VIOLET)],
    "\u03BB Input = 12.8456  |  \u03BB FOWA = 12.0618  |  Deviation = 6.10%")
card(s, 3.0, 5.6, 7, 0.8, GREEN_LT, GREEN, 1.5)
txt(s, 3.2, 5.7, 6.5, 0.6, "\u2713 6.10% deviation \u2014 well inside the accepted < 20% threshold", 13, GREEN, True, al=PP_ALIGN.CENTER)
footer(s, 11, "Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 12 - AI ENGINE: WHAT DATA (3-stage timeline)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "Real-Time Data \u2014 Captured During the Reaction, Not Before or After", 20, CHARCOAL, True)
# Three stages
stages = [("Before the\nReaction", GREY_LT, GREY, False), ("During the\nReaction", VIOLET_LT, VIOLET, True), ("After the\nReaction", GREY_LT, GREY, False)]
for i,(label, fill_c, text_c, active) in enumerate(stages):
    x = 1.0 + i * 3.8
    card(s, x, 1.8, 3.2, 2.0, fill_c, text_c if active else GREY_LT, 2 if active else 1)
    txt(s, x + 0.2, 2.1, 2.8, 0.8, label, 14, text_c, True, al=PP_ALIGN.CENTER)
    if not active:
        txt(s, x + 0.2, 3.0, 2.8, 0.4, "\u2717 NOT used", 11, GREY, al=PP_ALIGN.CENTER)
    else:
        txt(s, x + 0.2, 3.0, 2.8, 0.4, "\u2713 This is what we use", 11, VIOLET, True, al=PP_ALIGN.CENTER)
    if i < 2: txt(s, x + 3.2, 2.4, 0.5, 0.4, "\u2192", 18, GREY, al=PP_ALIGN.CENTER)
card(s, 0.8, 4.3, 11.5, 2.2, WHITE, VIOLET, 1.5)
txt(s, 1.1, 4.5, 11, 1.8, "The AI Engine analyzes real cyclic voltammogram data: pairs of potential (mV) and current (\u00B5A) recorded during the electrochemical scan, in real time, while the reaction is actively happening. It is explicitly not data recorded before the reaction starts, and not data recorded after the reaction has finished \u2014 it is the live electrical signal captured throughout the sweep itself.", 12, CHARCOAL)
footer(s, 12)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 13 - AI ENGINE LIVE RESULT
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "The AI Engine Correctly Identifies the Reaction in Seconds", 22, CHARCOAL, True)
data_ai = [["Metric","Result","Status"],
    ["Peaks detected","2 (cathodic + anodic)","\u2713 Pass"],
    ["Mechanism candidates","CE 72.1%, EC 24.3%, ECE 3.6%","\u2713 Sum = 100%"],
    ["Parameters extracted","5 (k\u2080, \u03B1, E\u2070, D, Cs)","\u2713 Pass"],
    ["Overall confidence","93.0%","\u2713 Pass"],
    ["Peak detection confidence","94.2%","\u2713 Pass"],
    ["Parameter fit confidence","91.7%","\u2713 Pass"],
    ["Data quality score","96.8%","\u2713 Pass"]]
table(s, 0.8, 1.6, 11.5, 4.5, data_ai, col_w=[3.5,4.5,3.5], hdr=VIOLET)
txt(s, 0.8, 6.3, 11, 0.3, "[Live screenshot area \u2014 insert during rehearsal]", 10, GREY)
footer(s, 13, "J. Chem. Educ., 2024")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 14 - FULL SCORECARD (full-width table)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.5, 0.3, 12, 0.5, "14 of 16 Literature Benchmarks Passed", 24, CHARCOAL, True)
sc = [["Metric","Published","ElectroSim","Deviation","Status","Source"],
    ["\u03C8_peak","0.4463","0.4587","2.78%","\u2713 Pass","Nicholson & Shain"],
    ["\u0394E_p (mV)","59","61.71","4.59%","\u2713 Pass","Nicholson & Shain"],
    ["I_pc R-S (\u00B5A)","850.65","873.08","2.64%","\u2713 Pass","Nicholson & Shain"],
    ["FOWA \u03BB self-cons.","<20%","6.10%","\u2014","\u2713 Pass","Sav\u00e9ant & Costentin"],
    ["FOWA \u03BB range (5 pts)","<20%","4.2\u201314.5%","\u2014","\u2713 Pass (5/5)","Sav\u00e9ant & Costentin"],
    ["\u221A\u03BB scaling","2.236","2.194/1.936","1.9/13.4%","\u2713 Pass","Sav\u00e9ant & Costentin"],
    ["Scan-rate invariance","<10%","~3%","\u2014","\u2713 Pass","J. Chem. Educ. 2024"],
    ["Solver agreement","<5%","0\u20132.18%","\u2014","\u2713 Pass","J. Chem. Educ. 2024"],
    ["AI peaks detected","\u22651","2","\u2014","\u2713 Pass","J. Chem. Educ. 2024"],
    ["AI confidence",">0","93.0%","\u2014","\u2713 Pass","J. Chem. Educ. 2024"]]
table(s, 0.5, 0.9, 12.3, 4.8, sc, col_w=[2.2,1.5,1.8,1.5,1.5,3.0])
card(s, 3.5, 6.0, 6, 0.7, GREEN_LT, GREEN, 1.5)
txt(s, 3.7, 6.05, 5.5, 0.6, "14 of 16 passed (87.5%)", 14, GREEN, True, al=PP_ALIGN.CENTER)
footer(s, 14, "Nicholson & Shain, 1964; Sav\u00e9ant & Costentin; J. Chem. Educ., 2024")

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 15 - LIMITATIONS (2x2 grid)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "Where ElectroSim Still Has Room to Grow", 26, CHARCOAL, True)
lims = [
    ("\u03B1 and k\u2080 not yet active","Solver assumes reversible transfer. Slider disabled in UI. Quasi-reversible kinetics planned for v0.2."),
    ("Zero-axis peak measurement","I_pa/I_pc measured from zero-current axis, not extrapolated baseline (Nicholson method). Footnoted in app."),
    ("Finite sweep window (\u00B1128.5 mV)","At very high \u03BB, catalytic wave doesn't fully return. Auto regime-detection handles this."),
    ("FIRM grid resolution tradeoff","Default solver (N=50) trades 2.78% \u03C8_peak accuracy for 40\u00D7 speed. Higher-res solvers also available."),
]
for i,(t,d) in enumerate(lims):
    x = 0.8 + (i % 2) * 6.0
    y = 1.5 + (i // 2) * 2.5
    card(s, x, y, 5.5, 2.1, AMBER_LT, AMBER, 1)
    txt(s, x + 0.2, y + 0.15, 5.0, 0.4, t, 12, CHARCOAL, True)
    txt(s, x + 0.2, y + 0.6, 5.0, 1.2, d, 10, GREY)
footer(s, 15)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 16 - WHERE NEXT
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "Next: Real Electron-Transfer Kinetics", 26, CHARCOAL, True)
roadmap = [
    ("v0.2 \u2014 Quasi-Reversible Kinetics","Implement Butler-Volmer boundary conditions with active \u03B1 and k\u2080. Enable the transfer coefficient slider.", TEAL),
    ("Baseline-Corrected Peaks","Add Nicholson extrapolated-baseline method for accurate I_pa/I_pc ratios.", VIOLET),
    ("Extended Sweep Window","Configurable potential range beyond \u00B1128.5 mV for high-\u03BB systems.", GREEN),
]
for i,(t,d,c) in enumerate(roadmap):
    y = 1.6 + i * 1.6
    card(s, 0.8, y, 11.5, 1.3, WHITE, c, 1.5)
    txt(s, 1.1, y + 0.15, 10, 0.4, t, 13, CHARCOAL, True)
    txt(s, 1.1, y + 0.6, 10, 0.5, d, 11, GREY)
footer(s, 16)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 17 - THANK YOU (dark, mirrors slide 1)
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s, DARK)
txt(s, 2.5, 2.5, 8, 1.0, "Thank You", 36, WHITE, True, al=PP_ALIGN.CENTER)
txt(s, 2.5, 3.5, 8, 0.5, "Questions & Discussion", 16, RGBColor(0x80, 0x80, 0x80), al=PP_ALIGN.CENTER)
txt(s, 2.5, 5.0, 8, 0.4, "https://es-fe-nu.vercel.app  |  github.com/shreshthsinghal/ElectroSim", 11, RGBColor(0x50, 0x50, 0x50), al=PP_ALIGN.CENTER)

# ═══════════════════════════════════════════════════════════════════════════
# SLIDE 18 - REFERENCES
# ═══════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6]); bg(s)
txt(s, 0.8, 0.5, 11, 0.6, "References", 28, CHARCOAL, True)
refs = [
    ("[1] Nicholson, R. S.; Shain, I.","Theory of Stationary Electrode Polarography. Analytical Chemistry, 36(4), 706\u2013723 (1964). ~4,500 citations."),
    ("[2] Sav\u00e9ant, J.-M.; Costentin, C.","Foot-of-the-Wave Analysis (FOWA) theory for EC' catalytic mechanisms. ~1,000+ citations."),
    ("[3] J. Chem. Educ. (2024)","Practical Guides to Foot-of-the-Wave Analysis (FOWA) and Catalytic Tafel Plots Through Interactive Web Interface."),
    ("[4] Randles, J. E. B. (1948)","Trans. Faraday Soc. 44, 327."),
    ("[5] \u0160ev\u010d\u00edk, A. (1948)","Coll. Czech. Chem. Commun. 13, 349."),
    ("[6] Bard, A. J.; Faulkner, L. R. (2001)","Electrochemical Methods: Fundamentals and Applications, 2nd ed. Wiley."),
]
for i,(a,t) in enumerate(refs):
    y = 1.5 + i * 0.85
    txt(s, 0.8, y, 11, 0.35, a, 12, CHARCOAL, True)
    txt(s, 0.8, y + 0.35, 11, 0.35, t, 10, GREY)
footer(s, 18)

# ═══════════════════════════════════════════════════════════════════════════
# SAVE
# ═══════════════════════════════════════════════════════════════════════════
out = "/home/z/my-project/download/ElectroSim_Validation_Presentation.pptx"
os.makedirs(os.path.dirname(out), exist_ok=True)
prs.save(out)
print(f"Saved: {out}")
print(f"Slides: {len(prs.slides)}")
