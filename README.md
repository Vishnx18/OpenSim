# OpenSim · local engineering workspace

**0.1.0a1 · unreleased · provisional name.** Build a model in your browser, run a numerical or analytical calculation locally, inspect its assumptions and export the case or the entire run. No account, paid services, cloud computation or telemetry. Designed for teaching and exploration. Engineering decisions require independent review.

## Split a solid into two materials

Open **Examples → Copper and steel bracket**. For your own outline, choose **3D builder → Sketch extrusion**, build the solid and select **Split into two materials**. This creates a separate study. A one-layer solid gets two layers so each section has positive thickness.

1. Choose the base and cap materials from 14 illustrative metals or type a custom conductivity. The case saves the actual values in W/(m·K).
2. Set **Depth layers** and **Join after layer**. For example, joining after layer 2 of 8 gives the base 25% of the depth and the cap 75%.
3. Choose **Run simulation → Interface** to inspect the join. Switch the 3D field to **Conductivity** to see the two sections.

In the [default bracket](examples/layerheat.json), 30 mm of copper followed by 30 mm of steel carries **3,460.74 W** from 100 °C to 20 °C. The interface reaches **91.11 °C**. Steel has one eighth the conductivity of copper, so its temperature drop is eight times larger.

The model assumes perfect contact, insulated sides, a constant profile and no internal heat source. See the [checks](docs/verification/layer-checks.md). Use **Heat through a solid** for single-material side cooling and generation.

## Simulate heat through a custom solid

Open **Examples → Heat through a solid**. The [bracket](examples/wedgeheat.json) starts at 100 °C on the base and 20 °C on the cap. Choose **Midplane** to cut the model at 30 mm. With insulated sides the slice reads **60 °C** and **622.933 W** flows toward the cap. Change either end temperature or the conductivity and choose **Run simulation**.

Use **Heat examples** under Model setup to open another editable case. Each choice preserves your current case.

| Example | What to check |
| --- | --- |
| [Cooled U-channel](docs/cases/cooled-channel-solid.json) | 432 W of internal heating plus 485.477 W from the base supply 146.139 W to the cap and 771.338 W to the sides. |
| [Heated gusset](docs/cases/heated-gusset.json) | With both ends at 20 °C, the middle reaches 42.5 °C. Each end removes 324 W. |
| [Reverse flow I-beam](docs/cases/beam-heat.json) | The hot cap supplies 54 W. The Z component of heat flux is negative. |
| [Side-cooled cube](docs/cases/cooled-cube.json) | Cool all four sides. Compare the slice mean with the [analytical solution](docs/verification/wedge-heat-checks.md). |

![A cooled U-channel cut at 60 mm with its temperature field, depth profile and boundary powers](docs/wedge-heat.png)

Choose a field and drag **Slice depth**. Click the exposed surface to read a wedge's mean temperature and XYZ flux. **Inspect face** always describes a whole exterior face. Negative outward power means heat enters the part. Through power is measured along +Z at the centre of the last visible layer. The temperature scale uses the full model. The complete mesh and fields remain available through **Export → ParaView VTU** and **Results CSV**.

This steady model uses one material, fixed end temperatures and one film coefficient shared by all sides. Zero insulates the sides. Internal heat is in W/m³. Use at least two layers for generation or convection, then refine the outline and depth to check convergence. See the [theory](docs/theory.md#steady-heat-flow-through-an-extrusion) and [file format](docs/api.md#steady-extrusion-heat).

## Build a solid from a sketch

Choose **3D builder → Sketch extrusion** or **Examples → Extruded bracket**. This opens a separate geometry case. Select **Edit outline** and drag vertices or enter their coordinates in millimetres. To resize the entire sketch, enter the width and height and choose **Apply size**. The lower-left corner of its bounding box stays fixed.

Enter **Extrusion depth**, choose the number of layers, name the base and cap, then choose **Build solid**. Click a face or select **Inspect face** to see its area, centroid and outward unit normal. The selected face is orange. Toggle **Mesh** to see the outer faces of the wedge elements.

![An L-shaped sketch extruded 60 mm with the cap selected](docs/extrusion.png)

Use **STL · mm** for the closed exterior, **DXF outline** for the profile, **ParaView VTU** for volume elements in metres and **Case JSON** to edit the design later. The CSV and print report include face measurements. Choose **Apply 3D heat** to solve for temperature in a separate case that retains the outline, face names, depth and layers. The original geometry remains available in the case library.

Try the [reversed U-channel](docs/cases/extrude-channel.json), [offset triangular gusset](docs/cases/extrude-gusset.json) or [I-beam](docs/cases/extrude-beam.json) through **Case library → Import case**. The beam illustrates quality warnings on thin webs. See the [reference values and mesh checks](docs/verification/extrusion-checks.md).

## Heat a part, cool it and inspect the stresses

Open **3D builder**. **Pulse demo** and **Stress demo** each start a new case using the same copper and Nichrome geometry.

### Watch heating and cooling

Choose **Pulse demo → Play**. The bridge starts at 20 °C, receives 40 mV for 120 s and cools for 180 s. The hottest cell reaches **26.25 °C** and ends at **23.22 °C**. Drag the timeline or press its arrow keys to inspect a computed step. **Go to peak** returns to the first maximum. The temperature scale stays fixed during playback.

![Heating pulse on three joined parts with an editable schedule and a temperature timeline](docs/pulse.png)

In **Heat flow → Transient**, add up to eight stages. Set duration in seconds, number of steps and a factor. For DC, a factor of −0.5 reverses current and gives one quarter of the heating. For manual inputs, 0.5 halves each section's watts. Zero turns generation off. Set the initial temperature and specific heat of each section. The baths stay active throughout. Import the [DC bridge](docs/cases/pulse-bridge.json) or [60 W manual heater](docs/cases/pulse-heater.json). **Export → Cell history CSV** includes every cell at every step. VTU contains the final state.

### Inspect stress and displacement

Choose **Stress demo → Mesh → Deformation**. The bridge generates about 57 W under steady voltage. Restraining axial expansion at both ends gives a peak von Mises stress of **37.19 MPa** on the Medium grid. Deformation scale exaggerates the view only. Select a stress component, displacement or yield utilization and click a face to inspect a cell.

![Steady Joule heating and bonded 3D brick stress with deformation exaggerated 1000 times](docs/solid-stress.png)

Under **Steady → Solid mechanics**, set the support, stress-free temperature and end forces. **Sliding** fixes left axial travel while permitting lateral contraction. **Clamped** fixes the left face and allows a transverse load. **Restrained** fixes axial travel on both ends. For purely mechanical loading, set both end temperatures to the stress-free value and turn heating off. Try the [cantilever](docs/cases/clamped.json), [two-metal joint](docs/cases/hot-joint.json) or [restrained bridge](docs/cases/bridge-stress.json).

The finite elements assume bonded small-strain linear elasticity. Heat affects stress in one direction. The yield factor uses illustrative material strengths and excludes fracture, fatigue, buckling and plasticity. Local maxima near clamps and corners depend on mesh resolution. See the [checks, limits and per-tool errors](docs/verification/study-checks.md).

### Compare designs

- **Compare materials** searches and sorts 14 illustrative metals by density, thermal or electrical conductivity, heat capacity and diffusivity. Select a section and apply a material. Edit specific heat or elastic properties for the selected analysis.
- **Design studies** below the model compares mesh sizes, time steps, materials, dimensions or active loads. Choose **Run study**. Enter a peak temperature limit to identify the lightest completed sample within it. **Open** creates a separate case. **Study CSV** records input fingerprints and outcomes. A failed sample remains visible and is excluded from ranking.
- **Material cost** multiplies each occupied section's mass by your price per kg. All prices should use the same currency. Download **Cost CSV** before leaving the case.
- Across the workspace, **Undo edit** and **Redo edit** move through up to 40 input edits in the current case. Rerun after editing. **Export → Print / Save PDF** uses your browser to print SI results, assumptions, reference checks, inputs and provenance.

## From voltage to a 3D temperature map

1. Open **3D builder → DC current** and choose **Nichrome bridge** under **Replace assembly**. Keep the 80 × 80 mm envelope and Medium resolution. Set **Left voltage** to **0.04 V** and run. You can also import the [DC case](docs/cases/bridge-dc.json).
2. Choose **Joule heating** in the 3D field list. The thin Nichrome section generates 55.90 W of the total 57.03 W. Inspect the section totals below the model.
3. Select **Use DC losses**. This opens a [separate thermal case](docs/cases/bridge-heating.json) with both ends fixed at 20 °C. Choose **Temperature** and **Explode**. The hottest cell reaches **37.02 °C**. Changing the voltage to 0.02 V and running again reduces generation to 14.26 W.
4. Try the [cooled bridge](docs/cases/bridge-cooled.json) through **Case library → Import case**. Two finite thermal contacts and three cooling surfaces replace the ideal joins and fixed temperatures. The peak rises to **39.56 °C** with the same electrical losses. **Use section averages** opens an editable copy with uniform heating inside each section. This preserves the watts per section and may change the local temperatures.

![Three-dimensional temperature map and section losses in the copper and Nichrome bridge](docs/joule.png)

Each driven heat run recalculates current on the edited geometry. To add a voltage directly, choose **DC Joule heating** under **Heating source**. Rerun older DC cases to see the new fields. This one-way model assumes ideal electrical contacts and fixed properties. Temperature cannot change the current. The example draws about 1,426 A in the model and is intended only for numerical exploration. See the [energy checks and mesh study](docs/verification/joule-checks.md).

## Build a multi-material heater

Open **3D builder → Replace assembly → 60 W · Nichrome heater**. Keep the default 80 × 80 mm envelope and Medium resolution. Select **Run simulation**, then **Temperature** and **Explode**. The 40 mm Nichrome section heats a 60 mm copper block and a 140 mm aluminium channel. Three cooled surfaces together remove 60 W. The hottest cell reaches **40.68 °C**.

![Three joined materials with a 60 W source, hotspot buttons and contact heat flow](docs/heater.png)

- Select a section under **Hottest cell per section** to cut directly to its peak. A cross marks the cell. **End** looks down the axis. The readout gives its position in mm. **Show full assembly** restores the view.
- Set **Split ratio** to 25% / 75% and split the Nichrome section. The two new pieces start at 10 and 30 mm with 15 and 45 W. Choose different materials, shapes or powers for the pieces. Each **Internal heat** input is the total watts generated in that section. The **Heat generation** field shows watts per cubic metre of occupied material.
- For two heat sources select **100 W · Dual heater**. A 30 W brass tube and 70 W steel channel share a copper block. The top of the copper removes about 48.12 W at the default settings. Change the contact resistances or cooling and compare the indicated temperatures.
- **Split** divides the watts with the length. **Copy** duplicates the watts. Reordering carries heating with the section. The mass and DC tools reuse the geometry and material constants in a separate case. These two heater presets use manual watts.

Import the exact [60 W](docs/cases/nichrome-heater.json) or [100 W](docs/cases/dual-heater.json) case through **Case library → Import case** to restore all dimensions and settings. Presets in the editor keep your envelope and resolution. These examples use illustrative constants. Check the [refinement study and numerical comparisons](docs/verification/assembly-checks.md) before interpreting local peaks.

## Cool individual surfaces in 3D

Open **3D builder → Replace assembly → Steel block · cooled end**. At the default dimensions and 100 °C left end, select **Run simulation**. With a 500 W/(m²·K) coefficient and 20 °C air, the right surface reaches **60 °C** and releases **128 W**. Set the ambient to 180 °C to reverse the flow. The surface table now shows −128 W.

Choose **Cooled copper · aluminium channel** or import [cooled-channel.json](docs/cases/cooled-channel.json) from **Case library**. Select **Surface flux** or **Surface temperature** in the 3D field menu. Coloured faces have convection. Grey faces include fixed ends, insulated faces and newly revealed cuts or contacts. Click a cell to read its exposed film samples. **Explode** shows the uncovered copper ledge next to the aluminium channel.

![Computed outward flux on four cooled surfaces and the remaining thermal contact](docs/surface-cooling.png)

- Use **Surface cooling → Add cooling surface** for each section and outward direction. The group covers every exposed face in that direction, including walls inside cavities. A step ledge covers only the area outside the adjacent profile. Shared faces retain their contact resistance.
- Enter the fluid temperature in °C and a coefficient in W/(m²·K). A film on the left or right end replaces that fixed temperature. Removing the film restores a fixed end. Check the temperature before running again.
- To use different cooling on two halves, add a **Top (+Y)** film and split the section. The halves start with identical side settings. Change either one and run. When reordering, side settings follow their section and end conditions stay at the assembly ends. A ledge retains its setting only while the same neighbours meet in the same order.
- The table reports outward power, area and mean surface temperature per group. The run manifest and CSV include individual face samples in SI. The 3D model assumes prescribed ambient temperatures and coefficients. It does not calculate the surrounding fluid flow.

[Single-block case](docs/cases/end-film.json) · [Verification and mesh refinement](docs/verification/cooling-checks.md) · [Surface model](docs/theory.md#surface-convection)

## Measure heat flow between parts

Choose **3D builder → Replace assembly → Copper · steel with contact**. Leave the 100 °C and 20 °C end temperatures unchanged and select **Run simulation**. For these two blocks, a contact resistance of 0.0005 m²·K/W gives **160 W** and a **12.5 K** jump. Change the resistance to zero and run again. The jump vanishes and heat flow increases to about 189.63 W.

For a three-material example, import [stepped-contact.json](docs/cases/stepped-contact.json) through **Case library → Import case**. Choose **Temperature** and **Explode** in the 3D view. Below it, select either join in **Thermal contact** and inspect flux, temperature jump or either surface temperature. Move the pointer over a square or use the face slider. Blank regions have no shared material. The map samples touching faces. The 3D colours and axial profile use cell-centred values.

![Temperature field and contact map for a copper block, aluminium channel and steel tube](docs/contact.png)

Each join has one uniform area-specific resistance between 0 and 1 m²·K/W. Splitting or copying inserts an ideal join and preserves the neighbours. Reordering keeps the resistance at its numbered position. Removing a middle part resets the new join to ideal. Changing analysis creates a separate case with default conditions. Reopen the saved thermal case to recover its contact settings. Older cases assume ideal contact. Run them again to populate the map.

[Two-block case](docs/cases/contact.json) · [Numerical checks](docs/verification/contact-checks.md) · [Equations and limitations](docs/theory.md)

## Explore the 24 tools

Choose **Examples** and search by model, solver, method or discipline. The six circular models link the section view, profile chart and 3D view. Move the station slider to inspect a value. Try selecting a second field, then rotate the part and toggle **Cutaway**. **STL · mm** exports the complete part at its specified dimensions. The annular flow example exports the fluid region.

| Example | What to try | Default result |
| --- | --- | --- |
| [Aluminium cooling pin](examples/fin.json) | Change the film coefficient and look at the tip temperature. | 6.926 W from the base |
| [Insulated hot pipe](examples/insulation.json) | Compare the insulated pipe with the bare pipe. | 8.983 W vs 37.699 W |
| [Hollow drive shaft](examples/torsion.json) | Set the bore radius to zero or reverse the torque. | 16.977 MPa peak shear |
| [Pressurised cylinder](examples/cylinder.json) | Switch from closed to open ends and check axial stress. | 10 MPa bore hoop stress |
| [Annular rotor](examples/disk.json) | Double the angular speed and compare the stress. | 8.389 MPa bore hoop stress |
| [Concentric oil passage](examples/annulus.json) | Probe velocity across the gap. | 9.499 L/min |

![Hoop stress across the wall of a pressurised cylinder](docs/cylinder.png)

Read the [numerical checks and tolerances](docs/verification/circular-checks.md). These examples use idealised material values. The stress and flow models have specific limits and provide no design certification.

## Solve heat flow on your outline

Open **Examples → Heated bracket**, or open a polygon case and choose **Apply heat flow** after generating its mesh. This creates a separate case with the same outline and refinement. The example fixes edge 6 → 1 at 100 °C and edge 2 → 3 at 20 °C.

1. Click a side or use **Selected edge**. Choose **Temperature**, **Heat flux**, **Convection** or **Insulated**. Positive applied flux adds heat. Keep at least one fixed temperature or convection edge. Fixed edges that meet must agree at the shared vertex.
2. Set the thickness in mm, conductivity and uniform heat generation. Choose **Run simulation**. Switch between **Temperature**, **Flux** and **Quality**. Arrows show the direction of heat flow. Point to a triangle for the two flux components.
3. Use **3D view** to inspect the through-thickness extrusion. **STL · mm** uses the specified thickness. The calculation assumes no variation through the thickness. Export **ParaView VTU** or **Results CSV** for the numerical fields.

![Temperature on a sketched bracket](docs/polygon-heat.png)

Splitting a side copies its condition to both halves. Removing a vertex keeps the condition of the preceding side. Replacing the outline resets the edge conditions. Compare several refinement levels before interpreting peak flux near corners. See [polygon mesh convergence](docs/verification/polygon-checks.md).

### Give two halves different cooling conditions

Load [split-cooling.json](docs/cases/split-cooling.json) via **Case library → Import case**, or open **Heated bracket** and click **+** beside vertex 2. Select each new edge and choose **Convection**. Set the air temperature to 15 °C on both. Use 120 W/(m²·K) on edge 2 → 3 and 65 W/(m²·K) on edge 3 → 4. Run again. The two halves remove about 3.73 W and 2.03 W. Each side can have a different ambient temperature. A negative film power means the air heats the panel.

![Two different convection conditions on a split edge](docs/convection.png)

## Build a model in sections

Choose **3D builder**. The example joins a 120 mm copper block to a 120 mm aluminium channel. To try two materials with identical geometry, select **Replace assembly → Half copper · half steel**. The length bar shows the proportion occupied by each section.

![A copper block and an aluminium channel separated for inspection, with their computed heat flow and temperature profile](docs/assembly.png)

1. Use **Split** to divide a section in the selected ratio, initially 50% / 50%. Each piece must be at least 5 mm long. Change the material, shape or length of either new part. **Copy** and **Add section** increase the overall length. The arrows move parts along X. **Equal lengths** divides the total evenly.
2. Pick from six shapes or select **Custom** in the shape menu. Fill adjoining squares on the 4 × 4 grid. Adjacent sections need at least one common square. Choose **Custom** in the material menu to enter density and thermal and electrical conductivities. Preset values are approximate teaching examples.
3. Choose **Run simulation**, then select a field from **Materials**. Click a face to inspect a cell. Use **Explode** to separate the pieces visually, **Cutaway** for an interior slice, and **Mesh** for surface edges. Drag to rotate or use the arrow keys. Scroll or use the zoom buttons. The camera controls include four standard views.
4. Choose **Heat flow**, **DC current** or **Mass properties** to start another analysis using the same sections and resolution. Each switch starts a separate case with default end conditions. Check those conditions before comparing results.
5. Choose **Full assembly** or one section, then use **STL · mm** to download the surface. **Export → ParaView VTU** saves the full volume and fields in SI. **Case JSON** preserves editable geometry and material constants. Use the case library to import it on another computer.

Each section STL has closed ends and keeps its position in the assembly. Use individual sections when joining an I-beam to a tube, channel or angle. Those combinations have edges where four surface triangles meet. OpenSim checks STL geometry before download and explains any blocked export. The volume calculations and full VTU export remain available. See the [QA report](docs/verification/desktop-checks.md).

The 3D assembly models accept 1–8 aligned prismatic sections with a common rectangular envelope. The ten earlier physics examples have interactive **3D view** controls. Their original dimensional assumptions remain in effect. The sketch tool can extrude an outline to STL. Freeform CAD import, assembly motion and arbitrary volumetric elasticity remain outside this version.

## Portable ZIP · Windows, macOS and Linux

Extract the entire ZIP into a writable folder on each computer. Install standard 64-bit CPython 3.14 with pip and venv. Use a native interpreter for your CPU. Python 3.14.11 was tested. NetworkX excludes the Python 3.14.1 patch, so upgrade that patch before installing. On distributions that package venv separately, install the matching 3.14 venv package. No Node.js or uv is required for the prebuilt ZIP.

| System | Start in the extracted OpenSim folder | Check examples without starting the server |
| --- | --- | --- |
| Windows 11 | Double-click **Start-OpenSim.cmd** or run `py -3.14 start.py` | `.\Start-OpenSim.cmd --check` |
| macOS | In Terminal run `sh Start-OpenSim.command` | `sh Start-OpenSim.command --check` |
| Linux | In a terminal run `sh Start-OpenSim.command` | `sh Start-OpenSim.command --check` |

Open the address printed in the terminal. Leave it open while working. Stop with Ctrl+C. First use downloads hash-checked packages. Later starts use the local .opensim-runtime folder. Extract afresh on each device and transfer cases via JSON. Do not copy virtual environments between devices. See [platform evidence](docs/verification/README.md) for the distinction between dependency availability and native tests.

## Start from a source checkout

Install Python 3.14, [uv](https://docs.astral.sh/uv/getting-started/installation/) and Node.js 24 including npm. Run from the folder containing dev.py. The first launch downloads locked open-source dependencies and builds the interface. Subsequent launches reuse local files and can run offline.

```sh
python dev.py run
```

Open the loopback address printed by Uvicorn in a modern browser (port 8765). Stop with Ctrl+C. On macOS or Linux use `python3.14` if `python` is unavailable. On Windows PowerShell use `py -3.14 dev.py run`. No shell activation is required. GitHub Actions runs the source tests on Ubuntu, Windows and macOS with Chromium. See [platform results](docs/verification/README.md#hosted-platforms).

### Testing on Windows 11 x64

Use a freshly extracted copy in a writable folder. Install x64 Python 3.14 with the Python launcher, Node.js 24 with npm and uv. Make all three available on PATH. Double-click **Test-Windows11.cmd** or run `py -3.14 scripts/check_windows11.py` in PowerShell. The script checks the Windows client build and interpreter, installs locked dependencies and Playwright Chromium, then runs the full verification suite including the local browser server on port 8766. Internet access is required for downloads. It overwrites windows11-test.log in this folder. Review local paths and diagnostics before sharing the log.

If the Python launcher is absent, use `python` in place of `py -3.14` after checking that `python --version` reports 3.14. The batch file does this automatically.

After verification, use `py -3.14 dev.py run` to start the interactive workspace. The hosted Windows runner passed automated checks. A Windows 11 client session remains unverified. See [verification](docs/verification/README.md).

### Try a case

The first visit solves the illustrative aluminum rod. Change the length from 1 to 2 m and run again. Flux halves from 16,400 to 8,200 W/m². Try **Examples** or import one of the following via **Case library**.

| Case | Independent prediction | Method and boundary |
| --- | --- | --- |
| [Rod](examples/heat.json) | Midpoint 333.15 K | Steady finite differences, 373.15 and 293.15 K ends |
| [Steel beam](examples/beam.json) | Center sag 0.000125 m | Simple supports, central 1,200 N |
| [Cantilever panel](examples/elastic.json) | Vertical reaction 1,000 N, support moment 400 N·m | 2D plane stress, 48 × 12 quadrilaterals |
| [Ideal Brayton](examples/brayton.json) | Efficiency 44.7955243% | Constant specific heats, pressure ratio 8 |
| [Cooling pulse](examples/transient.json) | Exact center 49.8166 °C after 40 s | Backward Euler, 101 nodes and 200 steps |
| [Damped oscillator](examples/vibration.json) | Undamped natural frequency 1.59155 Hz | Exact linear free response |
| [Harmonic drive](examples/forced.json) | Limiting amplitude 0.0532817 m at 1.5 Hz | Single mass with viscous damping and a cosine load |
| [Heated plate](examples/plate.json) | Exact center 349.26635 K | 2D finite volumes with a sine source and four fixed edges |
| [Water line](examples/pipe.json) | Pressure loss 40 Pa | Fully developed flow at Re 1,000 |
| [Water bridge](examples/network.json) | Junctions A and B at 40 Pa and 30 Pa, supply 1.1781 L/min | Five pipes, fixed supply and outlet total pressure |
| [L-bracket](examples/mesh.json) | Area 29,200 mm², perimeter 840 mm | One polygon, 45 nodes and 64 triangles at level 2 |

The [extruded bracket](examples/extrude.json) has a volume of 1,752,000 mm³ and a surface area of 108,800 mm². The 60 mm extrusion has 192 wedges in three layers.

The [heated bracket](examples/thermal2d.json) uses triangular elements. Its mean temperature is 74.2286 °C at level 2.

The three volume examples use [thermal conduction](examples/thermal3d.json), [DC conduction](examples/electric3d.json) and [mass properties](examples/mass3d.json). The default medium grids give 406.717 W, 499.572 A and 7.2384 kg respectively. Each case has separate [analytical reference checks](docs/verification/solid-checks.md).

Use the time slider on the cooling pulse or oscillator to inspect a saved instant. Switch the water line to 5 m/s for the smooth turbulent example. The pipe model rejects transitional flow.

### Draw an outline and generate triangles

Open **Examples → L-bracket**. The numbered vertices follow the outline. Use **Replace outline** to try a rectangle, taper or U-channel. Drag a vertex, focus it and use arrow keys, or type coordinates in millimetres. Select **+** beside a vertex to split its outgoing edge at the midpoint.

![The L-bracket with a quality map, element inspection and area measurement](docs/mesh.png)

Select **Generate mesh** after editing. **Quality** colours each triangle by shape. Point to one or enter its element number to see its area and quality. Compare levels 2 and 3. The triangle count rises from 64 to 256 and the minimum quality stays near 0.665. Uniform refinement preserves shape, so move vertices to correct slender elements.

- **Export → DXF outline** writes the original closed polyline in millimetres for CAD.
- **Export → ParaView VTU** writes triangles in metres with per-element area and quality. In ParaView, try *Surface With Edges* and colour by *quality*.
- **Case JSON** saves editable coordinates in metres. **Run manifest** and **Results CSV** also include the mesh and metrics.

Select **3D view**, set a depth and choose **STL · mm** to export a closed extrusion. The 2D mesh stores no depth. Choose **Extrude sketch** to save a separate solid using the current preview depth. On a thermal panel this copies its thickness and leaves the boundary conditions in the panel case. Use one simple outline of 3–24 vertices, without holes. Choose **Apply heat flow** to use these triangles in a thermal analysis with a physical thickness. The rectangular plate and plane stress tools retain their own meshes.

### Explore a pipe network

Open **Examples → Water bridge**. The 70 Pa supply feeds two paths joined by a cross-pipe. The internal junctions settle at 40 Pa and 30 Pa. Select pipe 5 on the diagram or in the table. The plot follows that pipe and the cross-flow is 0.23562 L/min from A to B.

![Calculated bridge flows and junction pressures in the local workspace](docs/network.png)

- Choose **Series**, **Parallel**, **Split flow** or **Water bridge** to replace the connections. The fluid and supply settings stay in place.
- Edit the endpoints, length in m and inner diameter in mm. S supplies the total pressure difference and T sets its zero reference. Use A–D for junctions and add up to ten pipes. Each pipe must be connected to the network.
- Raise supply Δp to 10,000 Pa in the bridge example and run again for turbulent flow. With 2,000 Pa the cross-pipe enters the unsupported transition range. The solver identifies that pipe.
- A negative flow means the physical direction is opposite to the endpoint order. The arrows show actual flow. A dashed pipe has zero flow. Select **Export → Results CSV** for signed flows in m³/s and pressures in Pa.

### Try 2D structural analysis

Open **Examples → Cantilever panel**. The default 1,000 N downward load acts across the right edge. The model predicts a 0.266 mm downward movement at the middle of that edge. The dashed rectangle marks the original panel. Use **True scale** or the deformation slider. Select a stress or strain, then move the pointer or focus the mesh and press the arrow keys. The clamp corners can be sensitive to mesh size.

![Plane stress and the computed vertical motion of a loaded cantilever panel](docs/elastic.png)

**Load preset** changes support and load values while keeping your geometry, material and mesh. Try **Tension** and run again. At the default cross-section, 2,500 N gives 5 MPa everywhere. Try **Pure bending** to see tension and compression on opposite faces. Modulus is entered in GPa. Case JSON, result tables and downloads retain SI values in Pa and m.

For a panel or a heated plate choose **Export → ParaView VTU**. The current solver reruns the saved inputs and writes one unscaled mesh with fields. Open the file in [ParaView](https://www.paraview.org/), click **Apply** and select a field under **Coloring**. For a structural file try **Warp By Vector** with `displacement_m` and a scale factor of 1 for physical displacement.

The integration uses [scikit-fem](https://github.com/kinnala/scikit-fem) for element assembly, [meshio](https://github.com/nschloe/meshio) for VTU writing and [D3 Scale Chromatic](https://github.com/d3/d3-scale-chromatic) for field colors. No GitHub account or separate ParaView installation is needed to run the solvers.

### Explore vibrations and heat

In **Harmonic drive**, select **Frequency response** above the plot. Click **Run at natural frequency** to drive the system at 1.59155 Hz using full precision. The steady amplitude becomes 0.0625 m. Set damping to zero and run again to see the growing oscillations.

![Harmonic drive with the applied force, mass displacement and frequency sweep](docs/forced.png)

Open **Heated plate**. Inspect the temperature with the pointer or focus the map and use the arrow keys. Switch to **X flux** or **Y flux** to inspect signed heat flow. Toggle **Mesh** to see the cell boundaries. The 51 × 35 example predicts 349.29790 K at the center, about 0.032 K above the analytical value. Heat rates are per metre of thickness.

![Steady 2D plate temperature with the center cell selected and its horizontal profile](docs/plate.png)

**New case** guides model setup. Ranges and defaults appear when a field receives focus. Inputs labeled °C are converted to K. Run details explain signs and verification. Use the selector above the plot, the arrow keys and the table view to inspect values. The beam deflection and oscillator travel are scaled for display. The rod diameter is schematic. The field legend flags any axis rescaling.

Each successful solve saves the latest snapshot for that case in IndexedDB at the current browser origin. Duplicate before rerunning to retain both variants. Switching cases discards unsaved edits. Clearing site data, changing browsers or changing port can make cases unavailable. Download case JSON to reopen, run JSON for provenance, or CSV for analysis. Import only case JSON. See [API and formats](docs/api.md).

### Rebuild and verify

After updating a source checkout, save your work and stop the previous server. Run `python dev.py setup` to refresh the dependencies and web build, then `python dev.py run` to restart the engine. Reload the browser at the same address. The [installation review](docs/verification/workspace-review.md) includes a live check for an outdated server or web build.

To run the full test suite from a clean checkout, use the commands below.

```sh
python dev.py setup
npm --prefix web exec -- playwright install chromium
python dev.py verify
python dev.py bench
```

Skip the browser install if /usr/bin/chromium is already available. On Linux lacking system libraries, install the OS dependencies for Playwright Chromium first. Verification builds production assets and starts its own loopback test engine on 8766. The measured [verification matrix](docs/verification/README.md) gives tolerances, test scope and limitations. To develop the UI, keep the server running, use `npm --prefix web run dev` in a second terminal and refresh after the bundle rebuilds. Restart the server after Python changes.

## Inside

[Architecture](docs/architecture.md) · [Theory and references](docs/theory.md) · [Solver tutorial](docs/sdk.md) · [Security](SECURITY.md) · [Dependency notices](docs/dependencies.md) · [Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Status](STATUS.md)

React, TypeScript and local SVG and canvas views share one FastAPI process with a typed Python registry and SciPy/NumPy. Each request is a bounded synchronous solve. There is no queue, cancellation API or remote storage. The ten original physics models cover steady and transient rods, plate conduction, beams, rectangular plane stress, ideal air cycles, free and forced vibration, pipe friction and steady pipe networks. The sketch editor uses Shapely and ezdxf. The polygon heat solver assembles linear finite elements on the same triangulation using NumPy and SciPy. Three.js renders the local 3D views. The assembly solvers use SciPy sparse matrices and NumPy volume integrals.

Original code uses [Apache-2.0](LICENSE) for permissive reuse and its explicit patent grant. Third-party licenses remain in force. Founder and maintainer: Vishnu Karthick Pandian C, B.Tech Mechanical Engineering, Amrita Vishwa Vidyapeetham, Coimbatore, India. This independent project implies no institutional endorsement or employment. The initial implementation and documentation were AI-assisted. See [governance and naming](GOVERNANCE.md) before any release.
