import streamlit as st
import numpy as np
import plotly.graph_objects as go

st.set_page_config(page_title="ElectroSim Sensor Hub", layout="wide")

# Immersive CSS Injection for Premium Device UI Aesthetics
st.markdown("""
    <style>
    .main .block-container { padding-top: 1.5rem; max-width: 96%; }
    .matrix-card {
        background: #0D1117;
        border: 1px solid rgba(0, 255, 204, 0.15);
        border-radius: 8px;
        padding: 15px;
        position: relative;
    }
    .matrix-status-dot {
        position: absolute;
        top: 15px;
        right: 15px;
        width: 10px;
        height: 10px;
        background-color: #00FFCC;
        border-radius: 50%;
        box-shadow: 0 0 8px #00FFCC;
    }
    .sidebar-header-custom {
        font-family: monospace;
        color: #8b949e;
        font-size: 0.85rem;
        text-transform: uppercase;
        letter-spacing: 1px;
        margin-bottom: 10px;
    }
    </style>
""", unsafe_allow_html=True)

# TOP ROW: Real-time Device Fleet Matrix Status Deck
st.markdown("### 🎛️ Live System Infrastructure Matrix")
col_m1, col_m2, col_m3, col_m4 = st.columns(4)

with col_m1:
    st.markdown('<div class="matrix-card"><div class="matrix-status-dot"></div><span style="color:#8b949e; font-size:0.8rem; font-weight:600;">STREAM NODE #01</span><h3 style="margin:5px 0 0 0; color:#FFF; font-family:monospace;">POTENTIOSTAT-A</h3><small style="color:#00FFCC;">● Telemetry Active</small></div>', unsafe_allow_html=True)
with col_m2:
    st.markdown('<div class="matrix-card"><div class="matrix-status-dot" style="background-color:#0099FF; box-shadow:0 0 8px #0099FF;"></div><span style="color:#8b949e; font-size:0.8rem; font-weight:600;">FLOW CONTROLLER</span><h3 style="margin:5px 0 0 0; color:#FFF; font-family:monospace;">MFC-MASS-LINK</h3><small style="color:#0099FF;">● Calibrated</small></div>', unsafe_allow_html=True)
with col_m3:
    st.markdown('<div class="matrix-card"><div class="matrix-status-dot"></div><span style="color:#8b949e; font-size:0.8rem; font-weight:600;">THERMOCOUPLE ARRAY</span><h3 style="margin:5px 0 0 0; color:#FFF; font-family:monospace;">CELL-TEMP-04</h3><small style="color:#00FFCC;">● 298.15 K Nominal</small></div>', unsafe_allow_html=True)
with col_m4:
    st.markdown('<div class="matrix-card"><div class="matrix-status-dot" style="background-color:#FF9900; box-shadow:0 0 8px #FF9900;"></div><span style="color:#8b949e; font-size:0.8rem; font-weight:600;">ACTIVE INK MATRIX</span><h3 style="margin:5px 0 0 0; color:#FFF; font-family:monospace;">COPPER-FORM-02</h3><small style="color:#FF9900;">⚡ Scan Cycle Pending</small></div>', unsafe_allow_html=True)

st.markdown("---")

# DUAL COLUMN ANALYTICAL LAYOUT
col_control, col_display = st.columns([1, 2], gap="large")

with col_control:
    st.markdown('<div class="sidebar-header-custom">📡 Hardware Channel Multiplexer</div>', unsafe_allow_html=True)
    target_channel = st.selectbox("Select Active Hardware Node", [
        "Channel Alpha: Planar Glassy Carbon Electrode",
        "Channel Beta: Rotating Disk Electrode (RDE)",
        "Channel Gamma: Drop-Cast Flexible Substrate Test Stand"
    ])
    
    st.markdown("<br>", unsafe_allow_html=True)
    st.markdown('<div class="sidebar-header-custom">🧬 Kinetic Solver Constraints</div>', unsafe_allow_html=True)
    
    # Real mathematical variables
    sim_lambda = st.slider("Catalytic Rate Flux Scalar (λ)", 0.0, 50.0, 5.0, step=0.5)
    sim_k0 = st.slider("Standard Heterogeneous Charge Transfer (k⁰)", 0.01, 2.0, 0.5, step=0.05)
    sim_alpha = st.slider("Symmetry Transfer Coefficient (α)", 0.3, 0.7, 0.5, step=0.05)
    
    st.markdown("<br>", unsafe_allow_html=True)
    st.markdown('<div class="sidebar-header-custom">⏱️ Sweep Signal Generator</div>', unsafe_allow_html=True)
    stream_active = st.toggle("🔌 Engage Real-Time Telemetry Streaming Noise", value=False)

with col_display:
    st.markdown("#### 📉 Voltammetric Analysis Terminal Frame")
    
    # Real mathematical equation parsing for Cyclic Voltammetry curves
    epsilon = np.linspace(6, -6, 400)
    
    # Kinetic math model calculation
    kf = sim_k0 * np.exp(-sim_alpha * epsilon)
    kb = sim_k0 * np.exp((1 - sim_alpha) * epsilon)
    
    # Catalytic kinetic regeneration current contribution
    psi_base = kf / (1 + (kf + kb) / (1 + np.sqrt(sim_lambda + 1e-5)))
    
    # Create scan loop direction split (forward/backward sweeps)
    psi_forward = psi_base + 0.1 * np.exp(-epsilon) / (1 + np.exp(-epsilon))**2
    psi_reverse = psi_base - 0.05 * np.exp(epsilon) / (1 + np.exp(epsilon))**2
    psi = np.concatenate([psi_forward[:200], psi_reverse[200:]])
    
    if stream_active:
        psi += np.random.normal(0, 0.01, 400)
        
    fig_cv = go.Figure()
    fig_cv.add_trace(go.Scatter(x=epsilon, y=psi, mode='lines', line=dict(color='rgba(0, 255, 204, 0.2)', width=12), hoverinfo='skip'))
    fig_cv.add_trace(go.Scatter(x=epsilon, y=psi, mode='lines', name='Active Channel Stream', line=dict(color='#00FFCC', width=3)))
    
    fig_cv.update_layout(
        template="plotly_dark",
        xaxis=dict(title="Dimensionless Potential (ε)", gridcolor="rgba(255,255,255,0.05)"),
        yaxis=dict(title="Dimensionless Current Flux (ψ)", gridcolor="rgba(255,255,255,0.05)"),
        hovermode="x unified", showlegend=False, margin=dict(l=10, r=10, t=10, b=10),
        plot_bgcolor="rgba(0,0,0,0)", paper_bgcolor="rgba(0,0,0,0)"
    )
    st.plotly_chart(fig_cv, use_container_width=True)