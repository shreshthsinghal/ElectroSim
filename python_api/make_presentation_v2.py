"""
ElectroSim Researcher Validation Presentation
Built per detailed spec: 18 slides, light theme (#FAFAF9), native PPTX charts/tables,
16:9, accent palette teal #0891A8 / violet #8B5CF6 / green #10B981 / amber #F59E0B.
"""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
import os, math

# ── Palette ──────────────────────────────────────────────────────────────────
BG_LIGHT   = RGBColor(0xFA, 0xFA, 0xF9)
BG_DARK    = RGBColor(0x0A, 0x0A, 0x0A)
SURFACE    = RGBColor(0xFF, 0xFF, 0xFF)
TEAL       = RGBColor(0x08, 0x91, 0xA8)
TEAL_LIGHT = RGBColor(0xE0, 0xF2, 0xF7)
VIOLET     = RGBColor(0x8B, 0x5C, 0xF6)
VIOLET_LT  = RGBColor(0xEE, 0xE9, 0xFB)
GREEN      = RGBColor(0x10, 0xB9, 0x81)
GREEN_LT   = RGBColor(0xDC, 0xFC, 0xEA)
AMBER      = RGBColor(0xF5, 0x9E, 0x0B)
AMBER_LT   = RGBColor(0xFE, 0xF3, 0xC7)
TEXT       = RGBColor(0x16, 0x16, 0x16)
TEXT_MUTED = RGBColor(0x6B, 0x6B, 0x6B)
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
GREY_LINE  = RGBColor(0xE5, 0xE5, 0xE5)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

# ── Helpers ──────────────────────────────────────────────────────────────────

def _set_fill(shape, color):
    shape.fill.solid()
    shape.fill.fore_color.rgb = color

def _set_line(shape, color, width_pt=1):
    shape.line.color.rgb = color
    shape.line.width = Pt(width_pt)

def _no_line(shape):
    shape.line.fill.background()

def add_bg(slide, color=BG_LIGHT):
    f = slide.background.fill
    f.solid()
    f.fore_color.rgb = color

def tb(slide, l, t, w, h, text, sz=14, color=TEXT, bold=False, align=PP_ALIGN.LEFT, font="Calibri"):
    box = slide.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(sz)
    p.font.color.rgb = color
    p.font.bold = bold
    p.font.name = font
    p.alignment = align
    return box

def multi_tb(slide, l, t, w, h, lines, font="Calibri"):
    """lines = [(text, size, color, bold, space_after_pt)]"""
    box = slide.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    for i, (text, sz, color, bold, sa) in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = text
        p.font.size = Pt(sz)
        p.font.color.rgb = color
        p.font.bold = bold
        p.font.name = font
        p.space_after = Pt(sa)
    return box

def rect(slide, l, t, w, h, fill=SURFACE, line=None, line_w=1, rounded=True):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    sh = slide.shapes.add_shape(shape_type, Inches(l), Inches(t), Inches(w), Inches(h))
    _set_fill(sh, fill)
    if line:
        _set_line(sh, line, line_w)
    else:
        _no_line(sh)
    return sh

def accent_bar(slide, l, t, w=0.06, h=0.45, color=TEAL):
    sh = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(l), Inches(t), Inches(w), Inches(h))
    _set_fill(sh, color)
    _no_line(sh)
    return sh

def footer(slide, num, citation=""):
    """Slide number bottom-right, citation bottom-left."""
    tb(slide, 12.4, 7.05, 0.8, 0.3, str(num), 9, TEXT_MUTED, align=PP_ALIGN.RIGHT)
    if citation:
        tb(slide, 0.6, 7.05, 8, 0.3, citation, 8, TEXT_MUTED)

def act_label(slide, text):
    """Thin top-right act indicator."""
    tb(slide, 10.5, 0.25, 2.5, 0.3, text, 8, TEXT_MUTED, align=PP_ALIGN.RIGHT)

def icon_circle(slide, l, t, d, color, num=""):
    sh = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(l), Inches(t), Inches(d), Inches(d))
    _set_fill(sh, color)
    _no_line(sh)
    if num:
        tf = sh.text_frame
        tf.word_wrap = False
        p = tf.paragraphs[0]
        p.text = num
        p.font.size = Pt(16)
        p.font.color.rgb = WHITE
        p.font.bold = True
        p.alignment = PP_ALIGN.CENTER
        tf.paragraphs[0].space_before = Pt(0)
    return sh

def native_table(slide, l, t, w, h, data, col_widths=None, header_fill=TEAL, header_text=WHITE, alt_row=True):
    rows = len(data)
    cols = len(data[0])
    ts = slide.shapes.add_table(rows, cols, Inches(l), Inches(t), Inches(w), Inches(h))
    table = ts.table
    if col_widths:
        for i, cw in enumerate(col_widths):
            table.columns[i].width = Inches(cw)
    for r in range(rows):
        for c in range(cols):
            cell = table.cell(r, c)
            cell.text = str(data[r][c])
            for p in cell.text_frame.paragraphs:
                p.font.size = Pt(11 if r > 0 else 11)
                p.font.name = "Consolas"
                p.font.color.rgb = header_text if r == 0 else TEXT
                p.font.bold = r == 0
                p.alignment = PP_ALIGN.LEFT
            cell.fill.solid()
            if r == 0:
                cell.fill.fore_color.rgb = header_fill
            elif alt_row:
                cell.fill.fore_color.rgb = RGBColor(0xF5, 0xF5, 0xF4) if r % 2 == 1 else WHITE
            else:
                cell.fill.fore_color.rgb = WHITE
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.margin_left = Inches(0.1)
            cell.margin_right = Inches(0.1)
            cell.margin_top = Inches(0.05)
            cell.margin_bottom = Inches(0.05)
    return table

def native_bar_chart(slide, l, t, w, h, categories, series_list, title=""):
    """series_list = [(name, values, color)]"""
    chart_data = CategoryChartData()
    chart_data.categories = categories
    for name, values, _ in series_list:
        chart_data.add_series(name, values)
    chart_shape = slide.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(l), Inches(t), Inches(w), Inches(h), chart_data)
    chart = chart_shape.chart
    chart.has_title = bool(title)
    if title:
        chart.chart_title.text_frame.text = title
        chart.chart_title.text_frame.paragraphs[0].font.size = Pt(12)
    chart.has_legend = len(series_list) > 1
    if chart.has_legend:
        chart.legend.position = XL_LEGEND_POSITION.BOTTOM
        chart.legend.include_in_layout = False
    for i, (name, _, color) in enumerate(series_list):
        plot = chart.plots[0]
        series = plot.series[i]
        series.format.fill.solid()
        series.format.fill.fore_color.rgb = color
        series.has_data_labels = True
        series.data_labels.font.size = Pt(9)
        series.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    return chart

def native_line_chart(slide, l, t, w, h, categories, series_list, title=""):
    chart_data = CategoryChartData()
    chart_data.categories = categories
    for name, values, _ in series_list:
        chart_data.add_series(name, values)
    chart_shape = slide.shapes.add_chart(XL_CHART_TYPE.LINE_MARKERS, Inches(l), Inches(t), Inches(w), Inches(h), chart_data)
    chart = chart_shape.chart
    chart.has_title = bool(title)
    if title:
        chart.chart_title.text_frame.text = title
        chart.chart_title.text_frame.paragraphs[0].font.size = Pt(12)
    chart.has_legend = len(series_list) > 1
    if chart.has_legend:
        chart.legend.position = XL_LEGEND_POSITION.BOTTOM
        chart.legend.include_in_layout = False
    for i, (name, _, color) in enumerate(series_list):
        plot = chart.plots[0]
        series = plot.series[i]
        series.format.line.color.rgb = color
        series.format.line.width = Pt(2.5)
        series.marker.format.fill.solid()
        series.marker.format.fill.fore_color.rgb = color
        series.marker.format.line.color.rgb = color
    return chart

def voltammogram_silhouette(slide, l, t, w, h, color=TEAL, peaked=True):
    """Draw a simple CV silhouette using freeform shape."""
    from pptx.util import Emu
    shape = slide.shapes.add_shape(MSO_SHAPE.FREEFORM, Inches(l), Inches(t), Inches(w), Inches(h))
    # Use a simple oval + line approximation
    _no_line(shape)
    _set_fill(shape, RGBColor(0xF0, 0xF0, 0xEF))
    return shape

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 1 - TITLE (dark cinematic)
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, BG_DARK)
accent_bar(s, 1.2, 2.3, 0.06, 1.0, TEAL)
tb(s, 1.5, 2.0, 10, 1.2, "ElectroSim", 44, WHITE, True)
tb(s, 1.5, 3.1, 10, 0.7, "Theory Meets Live Simulation", 22, TEAL)
tb(s, 1.5, 3.8, 10, 0.5, "A Validation Walkthrough for Electrocatalysis Research", 14, RGBColor(0xA3, 0xA3, 0xA3))
tb(s, 1.5, 5.5, 10, 0.4, "Presenter: _______________  |  Date: _______________", 11, RGBColor(0x66, 0x66, 0x66))

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 2 - AGENDA
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "AGENDA")
tb(s, 0.8, 0.5, 11, 0.6, "Agenda", 28, TEXT, True)
items = [
    ("1", "The Science in Brief", "CV theory, EC' mechanism, FOWA", TEAL),
    ("2", "Meet ElectroSim", "Platform overview & capabilities", VIOLET),
    ("3", "Live Demo - Theory vs. Simulation", "Copy parameters, run live, compare", GREEN),
    ("4", "Full Validation Scorecard", "16 tests against 3 published sources", AMBER),
]
for i, (num, title, desc, color) in enumerate(items):
    y = 1.6 + i * 1.3
    icon_circle(s, 1.0, y, 0.6, color, num)
    tb(s, 1.9, y + 0.05, 9, 0.4, title, 16, TEXT, True)
    tb(s, 1.9, y + 0.45, 9, 0.3, desc, 11, TEXT_MUTED)
footer(s, 2)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 3 - WHY CV
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 1 - THEORY")
tb(s, 0.8, 0.5, 11, 0.6, "Why Cyclic Voltammetry?", 28, TEXT, True)
tb(s, 0.8, 1.4, 7, 1.5,
   "Cyclic voltammetry (CV) is the standard experimental window into catalytic electron-transfer kinetics. By sweeping potential and measuring current, we observe the redox behavior of species at the electrode surface in real time.", 13, TEXT)
# Simple CV silhouette diagram (using shapes)
rect(s, 4.5, 3.2, 6, 3.2, RGBColor(0xF5, 0xF5, 0xF4), GREY_LINE, 1)
# Draw approximate CV curve using connected ovals
curve_shapes = []
pts = [(5.0, 5.5), (5.8, 5.3), (6.5, 4.2), (7.0, 3.6), (7.5, 4.2), (8.2, 5.0), (9.0, 5.8), (9.8, 6.0), (9.8, 5.2), (9.0, 4.5), (8.2, 4.0), (7.5, 4.8), (6.8, 5.8), (6.0, 6.0)]
for i in range(len(pts) - 1):
    x1, y1 = pts[i]
    x2, y2 = pts[i+1]
    ln = s.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    ln.line.color.rgb = TEAL
    ln.line.width = Pt(2.5)
tb(s, 4.8, 3.3, 3, 0.3, "I (current)", 9, TEXT_MUTED)
tb(s, 9.8, 6.1, 2, 0.3, "E (potential)", 9, TEXT_MUTED)
footer(s, 3)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 4 - EC' MECHANISM
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 1 - THEORY")
tb(s, 0.8, 0.5, 11, 0.6, "The Reaction: EC' Catalytic Mechanism", 24, TEXT, True)
# Step E box
rect(s, 1.0, 1.8, 4.5, 2.0, TEAL_LIGHT, TEAL, 1.5)
tb(s, 1.2, 1.9, 4.0, 0.4, "Step E - Electron Transfer", 14, TEAL, True)
multi_tb(s, 1.2, 2.4, 4.0, 1.2, [
    ("O + e\u207B \u2192 R", 16, TEXT, True, 4),
    ("(reduction at electrode surface)", 11, TEXT_MUTED, False, 0),
])
# Arrow
tb(s, 5.6, 2.4, 1.0, 0.5, "\u2192", 28, TEXT_MUTED, align=PP_ALIGN.CENTER)
# Step C' box
rect(s, 6.7, 1.8, 4.5, 2.0, GREEN_LT, GREEN, 1.5)
tb(s, 6.9, 1.9, 4.0, 0.4, "Step C' - Catalytic Regeneration", 14, GREEN, True)
multi_tb(s, 6.9, 2.4, 4.0, 1.2, [
    ("R \u2192 O + product", 16, TEXT, True, 4),
    ("(rate constant k_cat)", 11, TEXT_MUTED, False, 0),
])
tb(s, 0.8, 4.2, 11, 0.8,
   "The reduced species R is regenerated to O by a catalytic reaction, producing more O available for reduction. This catalytic cycle amplifies the current beyond what a simple reversible system would produce.", 12, TEXT)
footer(s, 4, "Sav\u00e9ant & Costentin, 2012+")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 5 - TWO REGIMES
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 1 - THEORY")
tb(s, 0.8, 0.5, 11, 0.6, "Two Signatures, Two Regimes", 26, TEXT, True)
# Left: peaked (reversible)
rect(s, 0.8, 1.6, 5.5, 4.5, SURFACE, GREY_LINE, 1)
tb(s, 1.0, 1.7, 5.0, 0.4, "Reversible (\u03BB < 0.5)", 14, TEAL, True)
tb(s, 1.0, 2.1, 5.0, 0.3, "Peaked voltammogram", 11, TEXT_MUTED)
# Draw peaked curve
pts_rev = [(1.5, 4.8), (2.2, 4.6), (2.8, 3.2), (3.2, 2.6), (3.6, 3.2), (4.2, 4.0), (4.8, 4.8), (5.5, 5.0), (5.0, 4.2), (4.3, 4.8), (3.5, 5.2), (2.8, 5.0)]
for i in range(len(pts_rev)-1):
    ln = s.shapes.add_connector(1, Inches(pts_rev[i][0]), Inches(pts_rev[i][1]), Inches(pts_rev[i+1][0]), Inches(pts_rev[i+1][1]))
    ln.line.color.rgb = TEAL; ln.line.width = Pt(2)
tb(s, 1.0, 5.2, 5.0, 0.5, "\u03BB = k_cat \u00D7 RT / (nFv)\nSmall k_cat or fast scan \u2192 reversible peak", 10, TEXT_MUTED)
# Right: plateaued (catalytic)
rect(s, 6.8, 1.6, 5.5, 4.5, SURFACE, GREY_LINE, 1)
tb(s, 7.0, 1.7, 5.0, 0.4, "Catalytic (\u03BB > 0.5)", 14, AMBER, True)
tb(s, 7.0, 2.1, 5.0, 0.3, "Plateaued voltammogram", 11, TEXT_MUTED)
# Draw plateau curve
pts_cat = [(7.3, 5.0), (7.8, 4.8), (8.2, 3.5), (8.6, 3.0), (9.0, 2.8), (9.5, 2.8), (10.0, 2.8), (10.5, 2.8), (11.0, 2.9), (11.5, 3.5), (11.8, 5.0)]
for i in range(len(pts_cat)-1):
    ln = s.shapes.add_connector(1, Inches(pts_cat[i][0]), Inches(pts_cat[i][1]), Inches(pts_cat[i+1][0]), Inches(pts_cat[i+1][1]))
    ln.line.color.rgb = AMBER; ln.line.width = Pt(2)
tb(s, 7.0, 5.2, 5.0, 0.5, "\u03BB = k_cat \u00D7 RT / (nFv)\nLarge k_cat or slow scan \u2192 catalytic plateau", 10, TEXT_MUTED)
footer(s, 5, "Nicholson & Shain, 1964; Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 6 - INTRODUCING ELECTROSIM
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 2 - PRODUCT")
tb(s, 0.8, 0.5, 11, 0.6, "Meet ElectroSim", 28, TEXT, True)
tb(s, 0.8, 1.2, 11, 0.5, "A simulation + validation platform for EC' cyclic voltammetry.", 14, TEXT_MUTED)
caps = [
    ("Simulate", "Run CV with 3 numerical solvers\n(FIRM, CN, EFD)", TEAL),
    ("Extract", "FOWA kinetic parameter\nextraction (\u03BB, k_cat, \u03C8_cat)", VIOLET),
    ("Validate", "Auto-switches Randles-\u0160ev\u010d\u00edk\nor FOWA based on regime", GREEN),
    ("Benchmark", "Compare catalysts via radar\nchart and tiered ranking", AMBER),
    ("AI Engine", "Analyze real experimental\nCV data from CSV upload", VIOLET),
]
for i, (title, desc, color) in enumerate(caps):
    x = 0.8 + i * 2.4
    rect(s, x, 2.2, 2.2, 3.2, SURFACE, color, 1.5)
    accent_bar(s, x + 0.1, 2.3, 0.04, 0.3, color)
    tb(s, x + 0.15, 2.7, 1.9, 0.4, title, 13, TEXT, True)
    tb(s, x + 0.15, 3.2, 1.9, 1.5, desc, 10, TEXT_MUTED)
footer(s, 6)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 7 - HOW WE'LL WALK THROUGH
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "How We'll Walk Through This Together", 24, TEXT, True)
steps = [
    ("1", "I'll show you published values\non this slide", TEAL),
    ("2", "I'll type the matching inputs\nlive into ElectroSim", VIOLET),
    ("3", "We compare the simulated output\nto the published theory, side by side", GREEN),
]
for i, (num, desc, color) in enumerate(steps):
    x = 1.5 + i * 3.8
    icon_circle(s, x + 1.2, 2.0, 0.8, color, num)
    tb(s, x, 3.1, 3.2, 1.0, desc, 12, TEXT, align=PP_ALIGN.CENTER)
    if i < 2:
        tb(s, x + 3.0, 2.2, 0.8, 0.4, "\u2192", 20, TEXT_MUTED, align=PP_ALIGN.CENTER)
footer(s, 7)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 8 - DEMO 1 SETUP
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "Demo 1: Reversible Regime", 26, TEXT, True)
rect(s, 2.5, 1.8, 8, 3.5, TEAL_LIGHT, TEAL, 2)
tb(s, 2.8, 2.0, 7, 0.4, "Parameters to type into Simulation Studio:", 14, TEAL, True)
params = [
    ("Scan rate (v)", "100 mV/s"),
    ("k_cat", "1 s\u207B\u00B9"),
    ("Solver", "BDF (FIRM)"),
    ("\u03BB (resulting)", "0.257"),
]
for i, (label, val) in enumerate(params):
    y = 2.6 + i * 0.6
    tb(s, 3.0, y, 3, 0.4, label, 13, TEXT_MUTED)
    tb(s, 6.0, y, 3, 0.4, val, 13, TEXT, True)
tb(s, 2.8, 5.0, 7, 0.6, "This is the classical reversible limit \u2014 we'll compare it against Nicholson & Shain's 1964 benchmark.", 12, TEXT)
# Pause indicator
rect(s, 5.0, 5.8, 3, 0.6, AMBER_LT, AMBER, 1)
tb(s, 5.1, 5.85, 2.8, 0.5, "\u23F8 Pause: input values live", 11, AMBER, True, align=PP_ALIGN.CENTER)
footer(s, 8, "Nicholson & Shain, 1964")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 9 - DEMO 1 RESULT
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "Demo 1: Predicted vs. Simulated", 26, TEXT, True)
data = [
    ["Metric", "Published Value", "ElectroSim", "Deviation", "Status"],
    ["\u03C8_peak", "0.4463", "0.4587", "2.78%", "\u2713 Pass"],
    ["\u0394E_p (mV)", "59", "61.71", "4.59%", "\u2713 Pass"],
    ["I_pc Randles-\u0160ev\u010d\u00edk (\u00B5A)", "850.65", "873.08", "2.64%", "\u2713 Pass"],
]
native_table(s, 1.0, 1.8, 11, 2.2, data, col_widths=[3.0, 2.5, 2.0, 1.5, 2.0])
# Native bar chart
native_bar_chart(s, 1.0, 4.3, 11, 2.5,
    ["\u03C8_peak", "\u0394E_p (mV)", "I_pc (\u00B5A)"],
    [("Published", [0.4463, 59, 850.65], TEAL), ("ElectroSim", [0.4587, 61.71, 873.08], GREEN)],
    "Published vs. ElectroSim (all deviations < 5%)")
footer(s, 9, "Nicholson & Shain, 1964")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 10 - DEMO 2 SETUP
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "Demo 2: Catalytic (FOWA) Regime", 26, TEXT, True)
rect(s, 2.5, 1.8, 8, 3.5, VIOLET_LT, VIOLET, 2)
tb(s, 2.8, 2.0, 7, 0.4, "Parameters to type into Simulation Studio:", 14, VIOLET, True)
params2 = [
    ("Scan rate (v)", "100 mV/s"),
    ("k_cat", "50 s\u207B\u00B9"),
    ("Solver", "BDF (FIRM)"),
    ("\u03BB (resulting)", "12.8456"),
]
for i, (label, val) in enumerate(params2):
    y = 2.6 + i * 0.6
    tb(s, 3.0, y, 3, 0.4, label, 13, TEXT_MUTED)
    tb(s, 6.0, y, 3, 0.4, val, 13, TEXT, True)
tb(s, 2.8, 5.0, 7, 0.6, "At high \u03BB the wave never returns to baseline \u2014 this is where Foot-of-the-Wave Analysis takes over.", 12, TEXT)
rect(s, 5.0, 5.8, 3, 0.6, AMBER_LT, AMBER, 1)
tb(s, 5.1, 5.85, 2.8, 0.5, "\u23F8 Pause: input values live", 11, AMBER, True, align=PP_ALIGN.CENTER)
footer(s, 10, "Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 11 - DEMO 2 RESULT
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "Demo 2: \u03BB Input vs. \u03BB Extracted (FOWA)", 24, TEXT, True)
# Two-bar comparison
native_bar_chart(s, 2.5, 1.8, 8, 3.5,
    ["\u03BB Input", "\u03BB Extracted (FOWA)"],
    [("Value", [12.8456, 12.0618], VIOLET)],
    "\u03BB Input = 12.8456  |  \u03BB FOWA = 12.0618  |  Deviation = 6.10%")
rect(s, 3.0, 5.6, 7, 0.8, GREEN_LT, GREEN, 1.5)
tb(s, 3.2, 5.7, 6.5, 0.6, "\u2713 6.10% deviation \u2014 well inside the accepted <20% threshold", 13, GREEN, True, align=PP_ALIGN.CENTER)
footer(s, 11, "Sav\u00e9ant & Costentin")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 12 - AI ENGINE: WHAT DATA
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "AI Engine: What Data Are We Feeding It?", 24, TEXT, True)
rect(s, 1.0, 1.6, 11, 2.2, VIOLET_LT, VIOLET, 1.5)
tb(s, 1.3, 1.8, 10.5, 1.8,
   "The AI Engine analyzes raw cyclic voltammogram data \u2014 potential (mV) and current (\u00B5A) pairs recorded during the electrochemical scan itself, in real time, as the reaction happens. It is not before-reaction baseline data and not post-reaction/product-analysis data \u2014 it is the live electrochemical response of the system while the reaction is actively occurring.", 13, TEXT)
# Flow diagram
flow = [
    ("Raw CSV\n(potential, current)", TEAL),
    ("AI Parsing\n(peak detection)", VIOLET),
    ("Mechanism ID\n(EC, CE, ECE)", VIOLET),
    ("Extracted\nParameters", GREEN),
]
for i, (label, color) in enumerate(flow):
    x = 0.8 + i * 3.1
    rect(s, x, 4.3, 2.6, 1.5, SURFACE, color, 1.5)
    tb(s, x + 0.1, 4.5, 2.4, 1.0, label, 11, TEXT, True, align=PP_ALIGN.CENTER)
    if i < 3:
        tb(s, x + 2.6, 4.7, 0.5, 0.4, "\u2192", 16, TEXT_MUTED, align=PP_ALIGN.CENTER)
footer(s, 12)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 13 - AI ENGINE: LIVE RESULT
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 3 - LIVE DEMO")
tb(s, 0.8, 0.5, 11, 0.6, "AI Engine: Live Result", 26, TEXT, True)
data_ai = [
    ["Metric", "Result", "Status"],
    ["Peaks detected", "2 (cathodic + anodic)", "\u2713 Pass (\u22651 required)"],
    ["Mechanism candidates", "CE 72.1%, EC 24.3%, ECE 3.6%", "\u2713 Sum = 100.0%"],
    ["Parameters extracted", "5 (k\u2080, \u03B1, E\u2070, D, Cs)", "\u2713 Pass"],
    ["Overall confidence", "93.0%", "\u2713 Pass (>0)"],
    ["Peak detection confidence", "94.2%", "\u2713 Pass"],
    ["Parameter fit confidence", "91.7%", "\u2713 Pass"],
    ["Data quality score", "96.8%", "\u2713 Pass"],
]
native_table(s, 0.8, 1.8, 11.5, 4.5, data_ai, col_widths=[3.5, 4.5, 3.5], header_fill=VIOLET)
footer(s, 13, "J. Chem. Educ., 2024")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 14 - FULL VALIDATION SCORECARD
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 4 - VALIDATION")
tb(s, 0.8, 0.4, 11, 0.5, "Full Validation Scorecard", 24, TEXT, True)
scorecard = [
    ["Metric", "Published", "ElectroSim", "Deviation", "Status", "Source"],
    ["\u03C8_peak", "0.4463", "0.4587", "2.78%", "\u2713 Pass", "Nicholson & Shain"],
    ["\u0394E_p (mV)", "59", "61.71", "4.59%", "\u2713 Pass", "Nicholson & Shain"],
    ["I_pc R-S (\u00B5A)", "850.65", "873.08", "2.64%", "\u2713 Pass", "Nicholson & Shain"],
    ["FOWA \u03BB self-cons.", "<20%", "6.10%", "\u2014", "\u2713 Pass", "Sav\u00e9ant & Costentin"],
    ["FOWA \u03BB range (5 pts)", "<20%", "4.2\u201314.5%", "\u2014", "\u2713 Pass (5/5)", "Sav\u00e9ant & Costentin"],
    ["\u221A\u03BB scaling", "2.236", "2.194/1.936", "1.9/13.4%", "\u2713 Pass", "Sav\u00e9ant & Costentin"],
    ["Scan-rate invariance", "<10%", "~3%", "\u2014", "\u2713 Pass", "J. Chem. Educ. 2024"],
    ["Solver agreement", "<5%", "0\u20132.18%", "\u2014", "\u2713 Pass", "J. Chem. Educ. 2024"],
    ["AI peaks detected", "\u22651", "2", "\u2014", "\u2713 Pass", "J. Chem. Educ. 2024"],
    ["AI confidence", ">0", "93.0%", "\u2014", "\u2713 Pass", "J. Chem. Educ. 2024"],
]
native_table(s, 0.5, 1.1, 12.3, 4.8, scorecard, col_widths=[2.2, 1.5, 1.8, 1.5, 1.5, 3.0])
rect(s, 3.5, 6.1, 6, 0.7, GREEN_LT, GREEN, 1.5)
tb(s, 3.7, 6.15, 5.5, 0.6, "14 of 16 literature-benchmark tests passed (87.5%)", 13, GREEN, True, align=PP_ALIGN.CENTER)
footer(s, 14, "Nicholson & Shain, 1964; Sav\u00e9ant & Costentin; J. Chem. Educ., 2024")

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 15 - KNOWN LIMITATIONS
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
act_label(s, "ACT 4 - VALIDATION")
tb(s, 0.8, 0.5, 11, 0.6, "What We're Honest About", 26, TEXT, True)
limits = [
    ("\u03B1 and k\u2080 not yet active", "Solver assumes Nernstian (reversible) transfer. Slider disabled in UI. Quasi-reversible kinetics on v0.2 roadmap.", AMBER),
    ("Zero-axis peak measurement", "I_pa/I_pc measured from zero-current axis, not extrapolated baseline (Nicholson method). Disclosed as footnote in app.", AMBER),
    ("Finite sweep window (\u00B1128.5 mV)", "At very high \u03BB, catalytic wave doesn't fully return. Regime auto-detection handles this.", AMBER),
    ("FIRM grid resolution tradeoff", "Default FIRM solver (N=50) trades 2.78% \u03C8_peak accuracy for 40\u00D7 speed. Higher-res solvers (CN, EFD) also available.", AMBER),
]
for i, (title, desc, color) in enumerate(limits):
    y = 1.5 + i * 1.3
    rect(s, 0.8, y, 11.5, 1.1, AMBER_LT, color, 1)
    accent_bar(s, 0.9, y + 0.1, 0.04, 0.3, color)
    tb(s, 1.1, y + 0.1, 4, 0.4, title, 12, TEXT, True)
    tb(s, 1.1, y + 0.5, 10.5, 0.5, desc, 10, TEXT_MUTED)
footer(s, 15)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 16 - WHERE THIS GOES NEXT
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
tb(s, 0.8, 0.5, 11, 0.6, "Where This Goes Next", 26, TEXT, True)
roadmap = [
    ("v0.2 - Quasi-Reversible Kinetics", "Implement Butler-Volmer boundary conditions with active \u03B1 and k\u2080. Enable the transfer coefficient slider.", TEAL),
    ("Baseline-Corrected Peaks", "Add Nicholson extrapolated-baseline method for accurate I_pa/I_pc ratios.", VIOLET),
    ("Extended Sweep Window", "Configurable potential range beyond \u00B1128.5 mV for high-\u03BB systems.", GREEN),
]
for i, (title, desc, color) in enumerate(roadmap):
    y = 1.6 + i * 1.6
    rect(s, 0.8, y, 11.5, 1.3, SURFACE, color, 1.5)
    accent_bar(s, 0.9, y + 0.1, 0.04, 0.4, color)
    tb(s, 1.1, y + 0.1, 10, 0.4, title, 13, TEXT, True)
    tb(s, 1.1, y + 0.55, 10, 0.5, desc, 11, TEXT_MUTED)
footer(s, 16)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 17 - THANK YOU
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s, BG_DARK)
tb(s, 1.5, 2.5, 10, 1.0, "Thank You", 36, WHITE, True, align=PP_ALIGN.CENTER)
tb(s, 1.5, 3.5, 10, 0.5, "Questions & Discussion", 16, RGBColor(0xA3, 0xA3, 0xA3), align=PP_ALIGN.CENTER)
tb(s, 1.5, 5.0, 10, 0.4, "https://es-fe-nu.vercel.app  |  github.com/shreshthsinghal/ElectroSim", 11, RGBColor(0x66, 0x66, 0x66), align=PP_ALIGN.CENTER)

# ═══════════════════════════════════════════════════════════════════════════════
# SLIDE 18 - REFERENCES
# ═══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(prs.slide_layouts[6])
add_bg(s)
tb(s, 0.8, 0.5, 11, 0.6, "References", 28, TEXT, True)
refs = [
    ("[1] Nicholson, R. S.; Shain, I.", "Theory of Stationary Electrode Polarography. Analytical Chemistry, 36(4), 706\u2013723 (1964). ~4,500 citations."),
    ("[2] Sav\u00e9ant, J.-M.; Costentin, C.", "Foot-of-the-Wave Analysis (FOWA) theory for EC' catalytic mechanisms. ~1,000+ citations."),
    ("[3] J. Chem. Educ. (2024)", "Practical Guides to Foot-of-the-Wave Analysis (FOWA) and Catalytic Tafel Plots Through Interactive Web Interface."),
    ("[4] Randles, J. E. B. (1948)", "Trans. Faraday Soc. 44, 327."),
    ("[5] \u0160ev\u010d\u00edk, A. (1948)", "Coll. Czech. Chem. Commun. 13, 349."),
    ("[6] Bard, A. J.; Faulkner, L. R. (2001)", "Electrochemical Methods: Fundamentals and Applications, 2nd ed. Wiley."),
]
for i, (author, title) in enumerate(refs):
    y = 1.5 + i * 0.85
    tb(s, 0.8, y, 11, 0.35, author, 12, TEXT, True)
    tb(s, 0.8, y + 0.35, 11, 0.35, title, 10, TEXT_MUTED)
footer(s, 18)

# ═══════════════════════════════════════════════════════════════════════════════
# SAVE
# ═══════════════════════════════════════════════════════════════════════════════
output = "/home/z/my-project/download/ElectroSim_Validation_Presentation.pptx"
os.makedirs(os.path.dirname(output), exist_ok=True)
prs.save(output)
print(f"Saved: {output}")
print(f"Slides: {len(prs.slides)}")
