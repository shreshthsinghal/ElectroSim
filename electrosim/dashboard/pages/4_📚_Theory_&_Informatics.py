import streamlit as st

st.set_page_config(page_title="Theory & Documentation", layout="wide")

st.markdown("## 📚 Theoretical Foundations & Numerical Methods")
st.markdown("---")

st.markdown("""
### ⚛️ 1. Electrochemical Boundary Equations
For standard $EC'$ catalytic mechanisms at a planar working electrode, the flux balances are constrained by 1D semi-infinite linear diffusion rules:

$$ \\frac{\\partial C_A}{\\partial t} = D_A \\frac{\\partial^2 C_A}{\\partial x^2} - k_{cat} C_A $$

### 🔢 2. Numerical Discretization Engine Architectures
* **Explicit Finite Difference (EFD):** Maps out local nodes over a uniform spatial step grid ($\\Delta x$). Simple, but limited by structural convergence rules ($CFL \\le 0.5$).
* **Crank-Nicolson (CN):** An implicit, second-order unconditionally stable multi-diagonal matrix architecture using a central-difference system split across temporal states ($t + \\Delta t$).
* **FIRM Algorithm:** An advanced implicit expanding spatial grid that condenses matrix size near the electrode boundary layer to accelerate simulation loops by over **10x**.
""")