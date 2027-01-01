# Assembly studies and numerical checks

All 84 reference comparisons across 21 registered tools passed locally on Linux x86-64 with CPython 3.14.11. Reproduce the [raw run](study-measurements.txt) with `python dev.py bench`. Run `python dev.py verify` to include the separate mesh, time-step and round-trip tests. A passed reference confirms the named calculation under its assumptions. It cannot certify an arbitrary design.

## Cooling and two-stage heating

An 80 mm steel cube starts at 350 K with both ends held at 300 K and insulated sides. At 60 s the analytic mean is 311.566107 K. The mean rise above the bath is 8 ΔT₀ / π² times the sum, over positive odd n, of exp(−(nπ/L)² kt/(ρ cₚ))/n². Here k = 50 W/(m·K), ρ = 7850 kg/m³ and cₚ = 470 J/(kg·K). Terms through n = 31 suffice at this time. The [time tests](../../tests/test_heat_history.py) require decreasing error along both refinement directions.

| Mean temperature error (K) | 10 steps | 40 steps | 120 steps |
| --- | ---: | ---: | ---: |
| Coarse | 2.32616 | 1.64679 | 1.49214 |
| Medium | 1.21777 | 0.56528 | 0.41514 |
| Fine | 1.02520 | 0.37517 | 0.22542 |

A second test starts this bar at 300 K. It applies 40 mV for 5 s and −20 mV for 10 s. Uniform conductivity 6 × 10⁶ S/m gives 768 and 192 W, or 5760 J in all. Two separate comparisons check integrated generation and the sum of stored energy change and boundary removal.

| Medium example | Peak at 120 s (°C) | Last peak at 300 s (°C) | Input (J) | Removed (J) | Stored (J) |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Pulse bridge](../cases/pulse-bridge.json) | 26.24875 | 23.22093 | 6843.09646 | 2156.86034 | 4686.23612 |
| [Manual pulse](../cases/pulse-heater.json) | 26.22385 | 22.83535 | 7200 | 1738.10628 | 5461.89372 |

The browser uses the same grid for all frames. Doubling and quadrupling the original 30 steps increases the pulse bridge peak to 26.29939 and 26.32537 °C. The final field is written to VTU. The tests independently reconstruct stored energy at each frame using the exported cell volumes, densities and heat capacities. One overtemperature test exposed a native sparse factorization retained by a failed request. Explicit release on the worker thread resolved a Python 3.14 shutdown error.

## Elasticity

The [brick tests](../../tests/test_solid_stress.py) exercise rigid motions, all six constant engineering strains and signed loads. A 200 mm long steel bar with 40 mm square section and E = 200 GPa carries 16 kN. Uniform traction gives 10 MPa and 10 µm travel. With no applied force and a 50 K rise, α = 12 µm/(m·K) predicts 0.12 mm free expansion. Axial restraint produces −120 MPa normal stress, 120 MPa equivalent stress. Opposite temperature changes reverse the sign.

The [clamped example](../cases/clamped.json) has a 500 N transverse end load. Integrating the support reactions recovers 500 N. Euler–Bernoulli theory predicts 0.03125 mm tip deflection. Maximum nodal displacement is 0.01942 mm on Coarse and 0.02740 mm on Medium. First-order bricks are stiff in bending and the finest 1728-cell block exceeds the current 1600-cell structural limit. Use this example to study discretization effects.

The [restrained bridge](../cases/bridge-stress.json) reaches 33.81 and 37.19 MPa on Coarse and Medium. Its Medium maximum nodal displacement is about 0.02140 mm. The [steel and aluminium joint](../cases/hot-joint.json) reaches 31.56 and 34.48 MPa. These are mesh observations for illustrative properties. Neither hotspot is established as converged. Thermal contact resistance does not permit sliding between the bonded components.

VTU checks compare every node and displacement vector against the run manifest. Browser checks cover material selection, deformation scale, history playback and CSV, separate trial cases, screening incomplete runs, cost integration and PDF generation. Read the [thermal and mechanical theory](../theory.md#heat-capacity-and-time-stepping) and [input limits](../api.md#time-studies).

## Comparisons by solver

| Tool | Comparison | Absolute error | Tolerance | Unit |
| --- | --- | ---: | ---: | --- |
| heat | Linear midpoint | 0 | 1e-09 | K |
| heat | Quadratic midpoint | 0 | 1e-09 | K |
| heat | Robin surface | 5.684e-14 | 1e-09 | K |
| plate | Insulated strip | 0 | 1e-09 | K |
| plate | Sine source, 21 × 21 | 0.001867 | 0.002 | K |
| beam | Simply supported · Point | 0 | 1e-12 | m |
| beam | Simply supported · Uniform | 0 | 1e-12 | m |
| beam | Cantilever · Point | 0 | 1e-12 | m |
| beam | Cantilever · Uniform | 0 | 1e-12 | m |
| elastic | Axial extension | 2.711e-20 | 1e-13 | m |
| elastic | Uniform X stress | 1.77e-08 | 1e-05 | Pa |
| elastic | Pure bending, 32 × 8 | 1.465e-06 | 1.92e-06 | m |
| brayton | 2× compression temperature | 7.105e-15 | 1e-09 | % |
| brayton | Net work at 50% efficiency | 0 | 1e-06 | J/kg |
| transient | Isothermal limit | 0 | 1e-10 | K |
| transient | Sine decay at 40 s | 0.07487 | 0.08 | K |
| vibration | Quarter period | 6.123e-17 | 1e-12 | m |
| vibration | Critical decay | 0 | 1e-12 | m |
| vibration | Overdamped decay | 1.11e-16 | 1e-12 | m |
| forced | Undamped resonance | 3.131e-14 | 1e-11 | m |
| forced | Off-resonance from rest | 1.343e-14 | 1e-11 | m |
| forced | Damped harmonic amplitude | 0 | 1e-11 | m |
| pipe | Laminar at Re 1,000 | 0 | 1e-11 | 1 |
| pipe | Smooth at Re 100,000 | 0 | 1e-11 | 1 |
| network | Series | 1.694e-21 | 1e-14 | m³/s |
| network | Parallel | 6.776e-21 | 1e-14 | m³/s |
| network | Bridge | 3.388e-21 | 1e-14 | m³/s |
| network | Turbulent pair | 2.168e-19 | 1e-13 | m³/s |
| mesh | L-bracket area by rectangle subtraction | 6.939e-18 | 1e-12 | m² |
| mesh | L-bracket shared nodes at level 2 | 0 | 0 | 1 |
| mesh | Equilateral triangle quality | 1.11e-16 | 1e-12 | 1 |
| thermal3d | Brick tensile stress | 4.284e-08 | 0.01 | Pa |
| thermal3d | Brick axial elongation | 2.05e-19 | 1e-12 | m |
| thermal3d | Free thermal expansion | 2.317e-18 | 1e-11 | m |
| thermal3d | Restrained thermal stress | 6.676e-06 | 0.01 | Pa |
| thermal3d | Cooling slab mean at 60 s | 0.5653 | 0.65 | K |
| thermal3d | Two-stage DC energy | 0 | 1e-07 | J |
| thermal3d | Stored plus removed heat | 1.819e-12 | 1e-07 | J |
| thermal3d | DC to heat transfer | 0 | 1e-08 | W |
| thermal3d | DC heated slab peak | 0 | 1e-09 | K |
| thermal3d | Two layers in series | 7.887e-12 | 1e-09 | W |
| thermal3d | First slice temperature | 1.705e-13 | 1e-09 | K |
| thermal3d | Two layers with contact | 5.208e-12 | 1e-09 | W |
| thermal3d | Surface temperature jump | 1.705e-13 | 1e-09 | K |
| thermal3d | Interface power balance | 4.668e-12 | 1e-09 | W |
| thermal3d | End film heat loss | 1.421e-13 | 1e-09 | W |
| thermal3d | End film surface temperature | 5.684e-14 | 1e-09 | K |
| thermal3d | Film power balance | 8.1e-13 | 1e-09 | W |
| thermal3d | Uniform slab peak | 5.684e-14 | 1e-09 | K |
| thermal3d | Two heaters through contact | 3.997e-14 | 1e-09 | W |
| thermal3d | Copper end loss | 4.263e-14 | 1e-09 | W |
| thermal3d | Steel end loss | 3.197e-14 | 1e-09 | W |
| electric3d | Series current | 7.958e-12 | 1e-08 | A |
| electric3d | Steel Joule loss | 5.258e-13 | 1e-09 | W |
| electric3d | Brass Joule loss | 5.311e-13 | 1e-09 | W |
| electric3d | Hollow steel conductor | 2.842e-14 | 1e-08 | A |
| electric3d | Ohmic dissipation | 4.163e-17 | 1e-10 | W |
| mass3d | Solid prism mass | 2.22e-16 | 1e-12 | kg |
| mass3d | Prism centre X | 4.163e-17 | 1e-12 | m |
| mass3d | Centroidal inertia X | 2.168e-19 | 1e-12 | kg·m² |
| thermal2d | Conduction and film in series | 3.997e-15 | 1e-09 | W |
| thermal2d | Ambient equilibrium | 0 | 1e-09 | K |
| thermal2d | Generated heat removed by films | 6.217e-15 | 1e-09 | W |
| thermal2d | Linear temperature patch | 1.705e-13 | 1e-09 | K |
| thermal2d | Fourier flux vector | 1.182e-11 | 1e-07 | W/m² |
| thermal2d | Cold edge removes 4 W | 9.77e-15 | 1e-10 | W |
| fin | Adiabatic tip at mL = ln 2 | 0 | 1e-10 | K |
| fin | Pin base heat rate | 0 | 1e-10 | W |
| fin | Zero tip heat rate | 0 | 1e-12 | W |
| insulation | Equal resistances, surface | 0 | 1e-10 | K |
| insulation | Equal resistances, rate | 5.684e-14 | 1e-10 | W |
| insulation | Flux at inner radius | 1.137e-13 | 1e-10 | W/m² |
| torsion | Solid shaft outer shear | 2.328e-10 | 1e-07 | Pa |
| torsion | Solid shaft twist | 0 | 1e-12 | rad |
| torsion | Shear at half radius | 1.164e-10 | 1e-07 | Pa |
| cylinder | Bore hoop for b/a = 2 | 1.863e-09 | 1e-07 | Pa |
| cylinder | Closed-end equilibrium | 2.328e-10 | 1e-07 | Pa |
| cylinder | Inner radial traction | 9.313e-10 | 1e-07 | Pa |
| disk | Annulus bore stress | 2.328e-10 | 1e-07 | Pa |
| disk | Free outer rim | 0 | 1e-08 | Pa |
| disk | Rim speed | 0 | 1e-12 | m/s |
| annulus | Annular flow integral | 8.132e-20 | 1e-14 | m³/s |
| annulus | Velocity at r = 15 mm | 1.665e-16 | 1e-12 | m/s |
| annulus | Pressure and wall drag | 0 | 1e-11 | N |
