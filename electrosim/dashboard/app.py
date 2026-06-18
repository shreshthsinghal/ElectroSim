import streamlit as st

st.set_page_config(page_title="ElectroSim Intelligence Platform", page_icon="⚡", layout="wide")

# Immersive CSS Injection to clone the NEXUS_LAB system status grid and typography
st.markdown("""
    <style>
    /* Reset background grids to deep carbon pitch */
    .main .block-container { padding-top: 2.5rem; max-width: 92%; }
    
    /* Global Tech Header Sub-Navbar */
    .global-nav {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 14px 24px;
        background: #000000;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        margin-bottom: 35px;
    }
    
    /* SaaS Hero Frame Typography */
    .saas-hero-title {
        font-size: 4rem;
        font-weight: 900;
        letter-spacing: -2px;
        color: #FFFFFF;
        line-height: 1.05;
        margin-bottom: 12px;
    }
    .gradient-text {
        background: linear-gradient(135deg, #00FFCC 0%, #0099FF 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    /* NEXUS_LAB System Status Block Design */
    .nexus-status-box {
        background: #000000;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 6px;
        padding: 16px;
        font-family: monospace;
        margin-bottom: 20px;
    }
    .nexus-header {
        font-size: 0.75rem;
        color: #8b949e;
        letter-spacing: 1px;
        text-transform: uppercase;
        margin-bottom: 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    .nexus-row {
        display: flex;
        justify-content: space-between;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        padding: 6px 0;
        font-size: 0.85rem;
    }
    .nexus-row:last-child {
        border-bottom: none;
    }
    .nexus-label {
        color: #8b949e;
    }
    .nexus-val {
        color: #FFFFFF;
        font-weight: 700;
    }
    
    /* Modern Grid Layouts */
    .dashboard-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 20px;
        margin-top: 30px;
    }
    .saas-card {
        background: #000000;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        padding: 24px;
        transition: all 0.2s ease;
    }
    .saas-card:hover {
        border-color: #00FFCC;
    }
    </style>
""", unsafe_allow_html=True)

# ---------------------------------------------------------
# 🪐 SIDEBAR LAYER: NEXUS_LAB Instrumentation Telemetry Clones
# ---------------------------------------------------------
with st.sidebar:
    st.markdown("<h2 style='color:#FFF; font-family:monospace; margin-bottom:0;'>NEXUS_LAB</h2>", unsafe_allow_html=True)
    st.markdown("<small style='color:#8b949e; font-family:monospace;'>v2.4.1-STABLE</small>", unsafe_allow_html=True)
    st.markdown("<br><hr style='border-color:rgba(255,255,255,0.1);'><br>", unsafe_allow_html=True)
    
    # SYSTEM_STATUS Grid Component Clone
    st.markdown("""
        <div class="nexus-status-box">
            <div class="nexus-header">
                <span>⚡ SYSTEM_STATUS</span>
                <span style="color:#00FFCC; font-size:12px;">●</span>
            </div>
            <div class="nexus-row">
                <span class="nexus-label">CPU_LOAD</span>
                <span class="nexus-val">47.3 %</span>
            </div>
            <div class="nexus-row">
                <span class="nexus-label">MEM_ALLOC</span>
                <span class="nexus-val">8.2 GB</span>
            </div>
            <div class="nexus-row">
                <span class="nexus-label">TEMP_CORE</span>
                <span class="nexus-val" style="color:#FF9900;">180°C</span>
            </div>
            <div class="nexus-row">
                <span class="nexus-label">PROC_ACT</span>
                <span class="nexus-val">156</span>
            </div>
        </div>
    """, unsafe_allow_html=True)

    # LIVE_SAMPLES Grid Component Clone
    st.markdown("""
        <div class="nexus-status-box">
            <div class="nexus-header">
                <span>🧪 LIVE_SAMPLES</span>
            </div>
            <div class="nexus-row" style="font-weight:700; color:#8b949e; font-size:0.75rem;">
                <span>ID</span><span>VAL</span><span>Δ</span>
            </div>
            <div class="nexus-row">
                <span style="color:#8b949e;">α-001</span><span>0.847</span><span style="color:#00FFCC;">+2.1</span>
            </div>
            <div class="nexus-row">
                <span style="color:#8b949e;">β-042</span><span>1.203</span><span style="color:#FF5555;">-0.8</span>
            </div>
            <div class="nexus-row">
                <span style="color:#8b949e;">γ-119</span><span>0.991</span><span style="color:#00FFCC;">+0.3</span>
            </div>
        </div>
    """, unsafe_allow_html=True)

# ---------------------------------------------------------
# 💻 MAIN LAYER: Global Suite Landing View
# ---------------------------------------------------------
st.markdown("""
    <div class="global-nav">
        <div style="display:flex; align-items:center; gap:10px;">
            <span style="font-family:monospace; font-weight:800; color:#FFF; letter-spacing:1px;">NEXUS_LAB // DASHBOARD</span>
        </div>
        <div style="font-family:monospace; font-size:0.85rem; color:#8b949e;">
            <span style="color:#00FFCC;">● PIPELINE STATUS: ONLINE</span>
        </div>
    </div>
""", unsafe_allow_html=True)

st.markdown('<div class="saas-hero-title">The global suite for <br><span class="gradient-text">electrocatalytic informatics</span></div>', unsafe_allow_html=True)
st.markdown("<p style='color:#8b949e; font-size:1.2rem; max-width:850px; margin-bottom:40px; line-height:1.45;'>An enterprise-grade cloud framework engineered to map out 1D linear semi-infinite diffusion simulation profiles, run high-fidelity inverse data-fit solvers, and benchmark novel materials variants side by side.</p>", unsafe_allow_html=True)

st.markdown("""
    <div class="dashboard-grid">
        <div class="saas-card">
            <h4 style="margin: 0 0 8px 0; color: #FFF; font-weight:700; font-family:monospace;">🌌 Voltammetric Simulation</h4>
            <p style="margin: 0; color: #8b949e; font-size: 0.9rem; line-height:1.45;">Simulate non-linear boundary states natively using the FIRM expanding-grid algorithms and Crank-Nicolson models.</p>
            <br><small style="color:#00FFCC; font-family:monospace; font-weight:700;">Select 'Simulation Console' on left menu →</small>
        </div>
        <div class="saas-card">
            <h4 style="margin: 0 0 8px 0; color: #FFF; font-weight:700; font-family:monospace;">🧪 Parameter Extraction</h4>
            <p style="margin: 0; color: #8b949e; font-size: 0.9rem; line-height:1.45;">Ingest raw experimental data streams directly from your potentiostat tools and run non-linear regression loops to isolate k_cat.</p>
            <br><small style="color:#0099FF; font-family:monospace; font-weight:700;">Select 'Parameter Extraction' on left menu →</small>
        </div>
    </div>
""", unsafe_allow_html=True)