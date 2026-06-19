import streamlit as st
import numpy as np
import plotly.graph_objects as go

st.set_page_config(page_title="Benchmarking Studio", layout="wide")

st.markdown("""
    <style>
    .geometric-block-purple { background-color: #090B0F; border-left: 6px solid #9B51E0; padding: 20px; margin-bottom: 20px; }
    </style>
""", unsafe_allow_html=True)

st.markdown("<h2>📊 Multi-Catalyst Benchmarking Studio</h2>", unsafe_allow_html=True)
st.markdown("---")

c1, c2, c3 = st.columns(3)
c1.metric(label="Target Overpotential (η @ 10 mA/cm²)", value="240 mV", delta="-15 mV (Variant B)", delta_color="inverse")
c2.metric(label="Peak Turnover Frequency (TOF max)", value="842 s⁻¹", delta="+120 s⁻¹ (Variant B)")
c3.metric(label="Calculated Onset Potential", value="0.18 V vs RHE")

st.markdown("---")
col_tafel, col_radar = st.columns([1, 1], gap="large")

with col_tafel:
    st.markdown("##### 📈 Overpotential vs. Log Current (Tafel Region)")
    log_j = np.linspace(-1, 2, 100)
    fig_tafel = go.Figure()
    fig_tafel.add_trace(go.Scatter(x=log_j, y=120 + 118 * log_j, mode='lines', name='Catalyst A', line=dict(color='#FF5733', dash='dash')))
    fig_tafel.add_trace(go.Scatter(x=log_j, y=80 + 40 * log_j, mode='lines', name='Catalyst B', line=dict(color='#00FFCC', width=3)))
    fig_tafel.update_layout(template="plotly_dark", xaxis_title="log (j / mA cm⁻²)", yaxis_title="Overpotential (η / mV)", margin=dict(l=10,r=10,t=10,b=10), plot_bgcolor="rgba(0,0,0,0)", paper_bgcolor="rgba(0,0,0,0)")
    st.plotly_chart(fig_tafel, use_container_width=True)

with col_radar:
    st.markdown("##### 🕸️ Multi-Metric Kinetic Score Profile")
    radar_categories = ['Onset Potential', 'Low Overpotential', 'Max TOF', 'Tafel Efficiency', 'Exchange Current']
    fig_radar = go.Figure()
    fig_radar.add_trace(go.Scatterpolar(r=[3, 2, 2, 3, 2], theta=radar_categories, fill='toself', name='Catalyst A', line=dict(color='#FF5733')))
    fig_radar.add_trace(go.Scatterpolar(r=[5, 5, 4, 5, 4], theta=radar_categories, fill='toself', name='Catalyst B', line=dict(color='#00FFCC')))
    fig_radar.update_layout(polar=dict(radialaxis=dict(visible=True, range=[0, 5], showticklabels=False), gridshape='linear'), template="plotly_dark", margin=dict(l=40,r=40,t=20,b=20), plot_bgcolor="rgba(0,0,0,0)", paper_bgcolor="rgba(0,0,0,0)")
    st.plotly_chart(fig_radar, use_container_width=True)