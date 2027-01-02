# Sketch extrusion and numerical checks

All 90 comparisons across 22 tools passed on Linux x86-64 using CPython 3.14.11. Run `python dev.py bench` for the [raw measurements](extrusion-measurements.txt) and `python dev.py verify` for API, numerical, export and browser tests.

## Reproduce the geometry

Open [the default bracket](../../examples/extrude.json) with **Case library → Import case**. In millimetres, subtract a 140 × 100 corner from a 240 × 180 rectangle. Multiply the remaining 29,200 mm² by 60 mm for volume. Add twice the profile area to the 840 mm perimeter times 60 mm for surface area. The X and Y centroid coordinates use the corresponding first moment of the large rectangle minus that of the cutout, divided by the remaining area.

| Case | Volume (mm³) | Exterior (mm²) | Centroid XYZ (mm) | Wedges |
| --- | ---: | ---: | --- | ---: |
| Extruded bracket | 1,752,000 | 108,800 | 96.027397, 70.821918, 30 | 192 |
| [Clockwise channel](../cases/extrude-channel.json) | 3,456,000 | 187,200 | 120, 75, 60 | 576 |
| [Offset gusset](../cases/extrude-gusset.json) | 81,000 | 16,200 | −20, −10, 7.5 | 32 |
| [I-beam](../cases/extrude-beam.json) | 1,800,000 | 254,400 | 0, 90, 150 | 1,920 |

The beam triggers triangle and wedge shape warnings. Its web is only 16 mm wide over 150 mm of clear height. This example illustrates why the geometric volume alone is insufficient to assess mesh suitability.

The [geometry tests](../../tests/test_extrusion.py) reverse a translated 3–4–5 triangle, check all six bracket side directions and both caps, and use independent scalar triple products to recover signed wedge volumes after VTU readback. The tests check the node tags and DXF units. [Browser tests](../../web/tests/extrusion.spec.ts) halve both in-plane dimensions, set the depth to 40 mm and recover 292,000 mm³ from the resulting binary STL. They also check face selection, saved SI coordinates, reload and conversion from a separate heated panel.

## Comparisons by solver

These absolute errors apply to the named references. They do not establish accuracy for arbitrary designs.

| Tool | Reference | Absolute error | Tolerance | Unit |
| --- | --- | ---: | ---: | --- |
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
