# Heat flow on sketched panels

Open [Heated bracket](../../examples/thermal2d.json) at refinement level 2. The left edge is at 100 °C, the short right edge at 20 °C. The other four edges and both faces are insulated. A 10 mm panel with conductivity 205 W/(m·K) gave a mean of 74.2286 °C. The fixed edges supplied 64.30966 W and removed 64.30966 W. The absolute imbalance was 1.99 × 10⁻¹³ W. These outputs describe this mesh. A reentrant corner can give a mesh-dependent flux peak.

![Heat flow direction and magnitude in the bracket](../polygon-flux.png)

## Independent checks

Every run checks a 200 × 100 × 10 mm rectangular panel with conductivity 10 W/(m·K). Fix the left edge at 293.15 K, apply an inward flux of 4000 W/m² at the right edge and insulate the rest. With x in metres, T = 293.15 + 400 x K and q = (−4000, 0) W/m². The cold edge must remove exactly 4 W. The maximum absolute errors and tolerances are in the table below.

For the refinement test both end temperatures are 293.15 K with uniform generation Q = 20,000 W/m³. The exact field is T = 293.15 + Q x (L − x)/(2 k). The exact area mean is 293.15 + Q L²/(12 k) = 299.8166667 K. The first mesh has no free nodes, which triggers a warning. Each refinement halves the triangle edge lengths and reduces the mean temperature error fourfold.

| Level | Triangles | Absolute mean error (K) | Absolute imbalance (W) |
| ---: | ---: | ---: | ---: |
| 0 | 2 | 6.66667 | 0 |
| 1 | 8 | 1.66667 | 8.88 × 10⁻¹⁶ |
| 2 | 32 | 0.416667 | 0 |
| 3 | 128 | 0.104167 | 5.33 × 10⁻¹⁵ |
| 4 | 512 | 0.0260417 | 2.93 × 10⁻¹⁴ |

The [backend tests](../../tests/test_thermal2d.py) also cover both windings, diagonal flux, signed flux with generation on the bracket, rejected inputs and the 5,632-triangle limit. At that limit the regular 24-sided outline has a symmetric continuous solution but the triangulation can be asymmetric. Comparing the coarse numerical mean with the exact symmetry value to machine precision was inappropriate. Swapping the hot and cold boundaries on the same mesh instead checks that the two solutions sum to 666.3 K at every node within 10⁻⁸ K.

The [browser tests](../../web/tests/polygon.spec.ts) transfer an edited outline, split and merge edges, reopen the result, block a missing temperature constraint and check physical STL thickness and field downloads. Independent reads with meshio and ezdxf check field order and the CAD outline. No new runtime dependencies were added.

## All 15 tools

All 41 comparisons passed on Linux x86-64 with CPython 3.14.11. Errors are absolute and rounded to four significant digits. A unit of 1 denotes a count or dimensionless quantity. Run `python dev.py bench` from the source checkout for [the full measurements](fifteen-tools.txt).

| Tool | Comparison | Error | Tolerance | Unit |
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
| thermal3d | Two layers in series | 7.887e-12 | 1e-09 | W |
| thermal3d | First slice temperature | 1.705e-13 | 1e-09 | K |
| electric3d | Hollow steel conductor | 2.842e-14 | 1e-08 | A |
| electric3d | Ohmic dissipation | 4.163e-17 | 1e-10 | W |
| mass3d | Solid prism mass | 2.22e-16 | 1e-12 | kg |
| mass3d | Prism centre X | 4.163e-17 | 1e-12 | m |
| mass3d | Centroidal inertia X | 2.168e-19 | 1e-12 | kg·m² |
| thermal2d | Linear temperature patch | 1.705e-13 | 1e-09 | K |
| thermal2d | Fourier flux vector | 1.182e-11 | 1e-07 | W/m² |
| thermal2d | Cold edge removes 4 W | 9.77e-15 | 1e-10 | W |
