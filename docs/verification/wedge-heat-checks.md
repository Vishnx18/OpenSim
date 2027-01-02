# Heat flow through extrusions and workspace verification

All 97 reference comparisons across 23 registered tools passed with CPython 3.14.11 on Linux x86-64. Run `python dev.py bench` for [raw results](wedge-heat-measurements.txt) and `python dev.py verify` for tests. The [thermal tests](../../tests/test_wedge_heat.py) include the independent calculations below.

## Three analytical checks

1. With insulated sides, heat flow is kA(T₀ − T₁)/D. A bracket with area 0.0292 m², depth 80 mm, conductivity 20 W/(m·K) and ends at 360 and 300 K carries 438 W. The axial flux is 15,000 W/m². Outward powers are −438 W at the base and +438 W at the cap. The [editable example](../../examples/wedgeheat.json) uses different inputs and carries 622.933 W. Additional tests check zero and reversed flow and the 32,768-wedge limit.
2. At 8 MW/m³ an insulated [gusset](../cases/heated-gusset.json) with both ends at 293.15 K generates 648 W. Its 15 mm depth and 10 W/(m·K) conductivity give a quadratic temperature profile with 315.65 K at the midplane and 308.15 K overall mean. The nodes match within 10⁻⁹ K and the layer-centre axial flux within 10⁻⁶ W/m². With 2, 4, 8 and 16 layers the absolute volume mean errors are 3.75, 0.9375, 0.234375 and 0.05859375 K.
3. A [100 mm cube](../cases/cooled-cube.json) has both ends at 360 K and four sides convecting to 300 K. With half-width a = 0.05 m, k = 10 W/(m·K) and h = 200 W/(m²·K), ha/k = 1. The even Robin modes have roots u tan(u) = 1 in (jπ, jπ + π/2). Projecting the constant end data and taking the area mean gives weights w(u) = (sin(u)/u)² / (1/2 + sin(2u)/(4u)). At half depth the mean equals 300 + 60 Σᵢⱼ w(uᵢ)w(uⱼ)/cosh(√(uᵢ² + uⱼ²)). Sixteen modes in each direction give **331.8615955004645 K**. This independently tests heat flow across the profile and along the extrusion.

| Profile level | Layers | Absolute midplane mean error (K) |
| --- | --- | --- |
| 0 | 2 | 6.4770 |
| 1 | 4 | 1.6319 |
| 2 | 8 | 0.42580 |
| 3 | 16 | 0.10888 |
| 4 | 32 | 0.02751 |

The live check uses level 2 and 8 layers with a 0.45 K tolerance. The editable cube uses level 3 and 16 layers. The refinement test requires each error to decrease by more than a factor of three and the finest error to stay below 0.03 K.

## Workflow and scope

The [browser tests](../../web/tests/wedge-heat.spec.ts) exercise all five examples, preserve the original solid, reload changed inputs, cut through an interior plane, probe a wedge and check full-depth exports. The Python tests read back VTU fields with meshio, reconstruct gradients from coordinates and nodal values, integrate convection independently for every side and check outward watts against generation. They also cover hot surroundings, equilibrium, invalid values, depth limits and interruption.

The solver assumes one material, steady conditions and one uniform side film. Uniform generation is optional. It cannot model radiation, thermal interfaces, time evolution or structural response of the extrusion. Refine both directions and check convergence for your own geometry, especially near corners. These tests cover idealized mathematical cases. Engineering use still requires independent validation.

## Reference comparisons

| Solver | Reference | Error | Tolerance | Unit |
| --- | --- | --- | --- | --- |
| heat | Linear midpoint | 0 | 1e-09 | K |
| heat | Quadratic midpoint | 0 | 1e-09 | K |
| heat | Robin surface | 5.6843e-14 | 1e-09 | K |
| plate | Insulated strip | 0 | 1e-09 | K |
| plate | Sine source, 21 × 21 | 0.0018671 | 0.002 | K |
| beam | Simply supported · Point | 0 | 1e-12 | m |
| beam | Simply supported · Uniform | 0 | 1e-12 | m |
| beam | Cantilever · Point | 0 | 1e-12 | m |
| beam | Cantilever · Uniform | 0 | 1e-12 | m |
| elastic | Axial extension | 2.7105e-20 | 1e-13 | m |
| elastic | Uniform X stress | 1.7695e-08 | 1e-05 | Pa |
| elastic | Pure bending, 32 × 8 | 1.4649e-06 | 1.92e-06 | m |
| brayton | 2× compression temperature | 7.1054e-15 | 1e-09 | % |
| brayton | Net work at 50% efficiency | 0 | 1e-06 | J/kg |
| transient | Isothermal limit | 0 | 1e-10 | K |
| transient | Sine decay at 40 s | 0.074874 | 0.08 | K |
| vibration | Quarter period | 6.1232e-17 | 1e-12 | m |
| vibration | Critical decay | 0 | 1e-12 | m |
| vibration | Overdamped decay | 1.1102e-16 | 1e-12 | m |
| forced | Undamped resonance | 3.1308e-14 | 1e-11 | m |
| forced | Off-resonance from rest | 1.3434e-14 | 1e-11 | m |
| forced | Damped harmonic amplitude | 0 | 1e-11 | m |
| pipe | Laminar at Re 1,000 | 0 | 1e-11 | 1 |
| pipe | Smooth at Re 100,000 | 0 | 1e-11 | 1 |
| network | Series | 1.6941e-21 | 1e-14 | m³/s |
| network | Parallel | 6.7763e-21 | 1e-14 | m³/s |
| network | Bridge | 3.3881e-21 | 1e-14 | m³/s |
| network | Turbulent pair | 2.1684e-19 | 1e-13 | m³/s |
| mesh | L-bracket area by rectangle subtraction | 6.9389e-18 | 1e-12 | m² |
| mesh | L-bracket shared nodes at level 2 | 0 | 0 | 1 |
| mesh | Equilateral triangle quality | 1.1102e-16 | 1e-12 | 1 |
| extrude | L-bracket volume | 2.1684e-19 | 1e-12 | m³ |
| extrude | L-bracket surface | 1.3878e-17 | 1e-12 | m² |
| extrude | L-bracket centroid X | 1.3878e-17 | 1e-12 | m |
| extrude | L-bracket centroid Y | 1.3878e-17 | 1e-12 | m |
| extrude | L-bracket centroid Z | 0 | 1e-12 | m |
| extrude | Outward face normals | 0 | 1e-12 | 1 |
| thermal3d | Brick tensile stress | 4.2841e-08 | 0.01 | Pa |
| thermal3d | Brick axial elongation | 2.0498e-19 | 1e-12 | m |
| thermal3d | Free thermal expansion | 2.3175e-18 | 1e-11 | m |
| thermal3d | Restrained thermal stress | 6.6757e-06 | 0.01 | Pa |
| thermal3d | Cooling slab mean at 60 s | 0.56528 | 0.65 | K |
| thermal3d | Two-stage DC energy | 0 | 1e-07 | J |
| thermal3d | Stored plus removed heat | 1.819e-12 | 1e-07 | J |
| thermal3d | DC to heat transfer | 0 | 1e-08 | W |
| thermal3d | DC heated slab peak | 0 | 1e-09 | K |
| thermal3d | Two layers in series | 7.887e-12 | 1e-09 | W |
| thermal3d | First slice temperature | 1.7053e-13 | 1e-09 | K |
| thermal3d | Two layers with contact | 5.2083e-12 | 1e-09 | W |
| thermal3d | Surface temperature jump | 1.7053e-13 | 1e-09 | K |
| thermal3d | Interface power balance | 4.6683e-12 | 1e-09 | W |
| thermal3d | End film heat loss | 1.4211e-13 | 1e-09 | W |
| thermal3d | End film surface temperature | 5.6843e-14 | 1e-09 | K |
| thermal3d | Film power balance | 8.1002e-13 | 1e-09 | W |
| thermal3d | Uniform slab peak | 5.6843e-14 | 1e-09 | K |
| thermal3d | Two heaters through contact | 3.9968e-14 | 1e-09 | W |
| thermal3d | Copper end loss | 4.2633e-14 | 1e-09 | W |
| thermal3d | Steel end loss | 3.1974e-14 | 1e-09 | W |
| electric3d | Series current | 7.9581e-12 | 1e-08 | A |
| electric3d | Steel Joule loss | 5.258e-13 | 1e-09 | W |
| electric3d | Brass Joule loss | 5.3113e-13 | 1e-09 | W |
| electric3d | Hollow steel conductor | 2.8422e-14 | 1e-08 | A |
| electric3d | Ohmic dissipation | 4.1633e-17 | 1e-10 | W |
| mass3d | Solid prism mass | 2.2204e-16 | 1e-12 | kg |
| mass3d | Prism centre X | 4.1633e-17 | 1e-12 | m |
| mass3d | Centroidal inertia X | 2.1684e-19 | 1e-12 | kg·m² |
| thermal2d | Conduction and film in series | 3.9968e-15 | 1e-09 | W |
| thermal2d | Ambient equilibrium | 0 | 1e-09 | K |
| thermal2d | Generated heat removed by films | 6.2172e-15 | 1e-09 | W |
| thermal2d | Linear temperature patch | 1.7053e-13 | 1e-09 | K |
| thermal2d | Fourier flux vector | 1.1823e-11 | 1e-07 | W/m² |
| thermal2d | Cold edge removes 4 W | 9.77e-15 | 1e-10 | W |
| fin | Adiabatic tip at mL = ln 2 | 0 | 1e-10 | K |
| fin | Pin base heat rate | 0 | 1e-10 | W |
| fin | Zero tip heat rate | 0 | 1e-12 | W |
| insulation | Equal resistances, surface | 0 | 1e-10 | K |
| insulation | Equal resistances, rate | 5.6843e-14 | 1e-10 | W |
| insulation | Flux at inner radius | 1.1369e-13 | 1e-10 | W/m² |
| torsion | Solid shaft outer shear | 2.3283e-10 | 1e-07 | Pa |
| torsion | Solid shaft twist | 0 | 1e-12 | rad |
| torsion | Shear at half radius | 1.1642e-10 | 1e-07 | Pa |
| cylinder | Bore hoop for b/a = 2 | 1.8626e-09 | 1e-07 | Pa |
| cylinder | Closed-end equilibrium | 2.3283e-10 | 1e-07 | Pa |
| cylinder | Inner radial traction | 9.3132e-10 | 1e-07 | Pa |
| disk | Annulus bore stress | 2.3283e-10 | 1e-07 | Pa |
| disk | Free outer rim | 0 | 1e-08 | Pa |
| disk | Rim speed | 0 | 1e-12 | m/s |
| annulus | Annular flow integral | 8.1315e-20 | 1e-14 | m³/s |
| annulus | Velocity at r = 15 mm | 1.6653e-16 | 1e-12 | m/s |
| annulus | Pressure and wall drag | 0 | 1e-11 | N |
| wedgeheat | Linear depth field | 0 | 1e-09 | K |
| wedgeheat | Fourier vector | 0 | 1e-07 | W/m² |
| wedgeheat | Signed end powers | 0 | 1e-08 | W |
| wedgeheat | Uniform source midplane | 0 | 1e-08 | K |
| wedgeheat | Uniform source exit powers | 0 | 1e-07 | W |
| wedgeheat | Cooled cube midplane mean | 0.4258 | 0.45 | K |
| wedgeheat | Side convection and reactions | 2.8422e-13 | 1e-08 | W |
