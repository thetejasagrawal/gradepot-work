// Verified Gradepot research, specification, model, and Phase 0 benchmark data.
// Grounded strictly in 20-gradepot/research/* and 20-gradepot/phase0/reports/*.

export const LUT_FAILURE_MODES = [
  {
    idx: '01',
    defect: 'Baked Exposure Lock-In',
    cube: 'Maps fixed RGB code values (e.g. 0.414) to a fixed S-curve pivot. A +1.2 EV bright shot clips; a -1.0 EV shot collapses to mud.',
    cook: 'Measures scene log2 exposure distribution via Active Color Sight and anchors middle grey dynamically while preserving intentional key bias.',
  },
  {
    idx: '02',
    defect: 'Entangled Camera & DRT',
    cube: 'Fuses camera LOG decoding, arbitrary white balance, look math, and legacy Rec.709 clipping inside one irreversible 33³ cube.',
    cook: 'Decouples Stage 0 camera normalization (UniConvert -> ACES2065-1) from the ACEScct look graph and a swappable modern DRT (ACES 2.0, OpenDRT, AgX).',
  },
  {
    idx: '03',
    defect: 'Melanin Shadow Bias',
    cube: 'Point-wise RGB lookup cannot tell concrete shadow from deep skin (MST 7–10, L* 14–45), turning dark faces ashy cyan under teal-orange LUTs.',
    cook: 'Mask-scoped Melanin Shadow Guard rejects upstream cyan shadow split strictly inside skin corridors while keeping full background cyan.',
  },
  {
    idx: '04',
    defect: 'Display-Referred Clipping',
    cube: 'Finite [0, 1]³ domain clamps HDR speculars > 1.0, causing neon LEDs, sunlit clouds, and skin highlights to bend into harsh plastic edges.',
    cook: 'Operates in unbounded scene-linear AP0/AP1 with physical emulsion soft-ceiling roll-off and constant-hue gamut compression.',
  },
  {
    idx: '05',
    defect: 'Zero Spatial or Temporal Physics',
    cube: 'Cannot model optical halation scatter, specular bloom, density-weighted grain, or scene-cut-aware temporal stability across video shots.',
    cook: 'Explicitly models spatial_optical operators plus Fast Guided Filter matting (98.08% halo cut) and EMA cut-snap temporal tracking (0.0035 ΔE flicker).',
  },
  {
    idx: '06',
    defect: 'Opaque Black Box',
    cube: '35,937 lattice vertices erase creative causality. You cannot inspect why a look works, turn off halation, or graft one stage onto another.',
    cook: 'Human-readable JSON DAG of 14 typed physical and perceptual nodes — toggleable, diffable, morphable in OKLab, and bridgeable to 4 host formats.',
  },
]

export const ADAPTIVE_STAGES = [
  {
    idx: '00',
    stage: 'Stage 0A · Normalization',
    title: 'UniConvert to ACES2065-1',
    metric: '16+ LOG curves · DNG / Gain Maps',
    summary:
      'Every incoming camera, RAW sensor, smartphone HDR gain map, or stripped JPEG is landed onto neutral scene-linear ACES2065-1 (AP0) before any creative decision runs.',
    snippet: `{
  "stage": "0A_normalization",
  "scene_linear_space": "ACES2065-1",
  "working_space": "ACEScct",
  "middle_grey_acescct": 0.413588,
  "tier_cascade": ["DNG/ISO21496-1", "6-param-LOG-inverter", "1-shot-cook-idt"]
}`,
  },
  {
    idx: '01',
    stage: 'Stage 0B · Scene Balance',
    title: 'Sunset Lock & Bimodal Guard',
    metric: '45 mired bimodality threshold',
    summary:
      'Separates genuinely misbalanced unimodal frames from intentional golden-hour sunsets or mixed practical tungsten rooms so automatic neutralization never kills warm atmospheric intent.',
    snippet: `{
  "stage_0b_scene_balance": {
    "enabled": true,
    "preserve_original_lighting": 0.80,
    "illuminant_bimodality_threshold_mired": 45,
    "exposure_rescue_ev_bounds": [-2.5, 2.5],
    "noir_key_preservation_floor_ev": -1.4
  }
}`,
  },
  {
    idx: '02',
    stage: 'Stage 01 · Active Color Sight',
    title: 'Single-Pass GPU Telemetry',
    metric: '37 µs @ 512×288 WGSL',
    summary:
      'A single shared-memory WebGPU kernel extracts log2 luminance histograms, OKLCH vectorscopes, Monk Skin Tone (MST 1–10) distributions, and highlight headroom with zero CPU readback stalls.',
    snippet: `{
  "sight_telemetry": {
    "kernel": "sight_reduce.wgsl",
    "gpu_time_us": 37,
    "signals": [
      "luminance_histogram_log2",
      "vectorscope_oklch",
      "skin_mst_corridor",
      "illuminant_bimodality_mired"
    ]
  }
}`,
  },
  {
    idx: '03',
    stage: 'Stage 02–03 · Adaptive Graph',
    title: '14-Node ACEScct & OKLCH DAG',
    metric: '2.40–6.66 ms @ 4K · 14× less VRAM',
    summary:
      'Topology-specialized GPU fusion compiles only the active nodes into one register-resident pass: photochemical print curves, subtractive dye saturation, split-toning, halation, grain, and zero-halo skin corridors.',
    snippet: `{
  "execution": "cook_mega_fused",
  "vram_traffic_4k_mb": 132.7,
  "unfused_14pass_mb": 1858.0,
  "parity_max_de2000": 0.10894,
  "active_nodes": [
    "primary_balance", "halation", "film_negative_print",
    "tone_curve", "subtractive_saturation", "split_tone",
    "semantic_layer:skin_guard", "film_grain"
  ]
}`,
  },
  {
    idx: '04',
    stage: 'Stage 04 · Output & Bridge',
    title: 'Swappable DRT & Host Export',
    metric: '.cook · .dctl · .xmp · .clf · .cube',
    summary:
      'Renders through a decoupled Display Rendering Transform (ACES 2.0 CAM/JMh, OpenDRT v1.1, or AgX) for SDR and HDR displays, and exports cleanly to DaVinci Resolve, Lightroom Classic, and OpenColorIO 2.6.',
    snippet: `{
  "output_transform": {
    "drt": "ACES_2.0_CAM",
    "target_display": "Rec709_100nit_2.4",
    "surround": "dim"
  },
  "exporters_verified": {
    "resolve_dctl": "PASS",
    "lightroom_xmp_32_agrd": "PASS",
    "ocio_2_6_clf": "PASS",
    "legacy_cube_33": "PASS"
  }
}`,
  },
]

export const COOK_NODES_14 = [
  { id: '01', type: 'primary_balance', opClass: 'point_color', space: 'Linear AP1 / ACEScct', desc: 'Scene-referred exposure EV, Kelvin/duv white balance, contrast pivot, and offset lift.' },
  { id: '02', type: 'tone_curve', opClass: 'point_color', space: 'ACEScct', desc: 'Parametric H&D sensitometric S-curve or PCHIP monotonic spline with soft highlight shoulder.' },
  { id: '03', type: 'color_matrix_3x3', opClass: 'point_color', space: 'Linear AP1', desc: 'Row-sum-1 neutral-preserving 3×3 channel crosstalk and primary hue sculpting (Lie-group morphable).' },
  { id: '04', type: 'film_negative_print', opClass: 'point_color', space: 'Log Density / AP1', desc: 'Photochemical negative-to-print dye emulation (2383 / 2393 / ENR bleach-bypass density curves).' },
  { id: '05', type: 'subtractive_saturation', opClass: 'point_color', space: 'OKLab / Density', desc: 'Film-like saturation that deepens luminance as chroma rises, avoiding digital neon clipping.' },
  { id: '06', type: 'split_tone', opClass: 'point_color', space: 'OKLab Cartesian', desc: 'Perceptually uniform shadow/midtone/highlight tint balance with smooth luminance crossover.' },
  { id: '07', type: 'hsl_qualifier_curves', opClass: 'point_color', space: 'OKLCH', desc: 'Periodic C¹ hue-vs-hue, hue-vs-sat, and hue-vs-luma sculpting (e.g. calming neon grass to pine).' },
  { id: '08', type: 'gaussian_color_regions', opClass: 'point_color', space: 'OKLab (GLUT)', desc: 'Smooth localized 3D Gaussian color lobes with Hungarian pairing for artifact-free look morphing.' },
  { id: '09', type: 'chromatic_gamut_map', opClass: 'point_color', space: 'AP1 / OKLCH', desc: 'Out-of-gamut LED and high-chroma boundary compression preserving constant perceptual hue.' },
  { id: '10', type: 'semantic_layer', opClass: 'semantic_mask', space: 'Guided Mask × OKLab', desc: 'Scoped skin corridor (Melanin Shadow Guard), sky, foliage, or foreground/background depth separation.' },
  { id: '11', type: 'halation', opClass: 'spatial_optical', space: 'Linear AP1 (Tile)', desc: 'Physical red-orange emulsion scatter around high-energy speculars with HDR soft-ceiling clamp.' },
  { id: '12', type: 'bloom_diffusion', opClass: 'spatial_optical', space: 'Linear AP1', desc: 'Optical lens mist and highlight veil diffusion without washing out dark shadow floors.' },
  { id: '13', type: 'film_grain', opClass: 'spatial_optical', space: 'Luminance-Weighted', desc: 'Organic silver-halide grain modulated by midtone/shadow density and resolution scale.' },
  { id: '14', type: 'optical_vignette', opClass: 'spatial_optical', space: 'Linear AP1', desc: 'Natural cosine-fourth lens falloff with controllable anamorphic eccentricity and feather.' },
]

export const CHEF_TIERS = [
  {
    tier: 'Chef-1-Tiny',
    params: '0.8B (0.72B LM + 80M ViT)',
    weights: '487 MB (Q4 / INT8)',
    peakRam: '562 MB (mmap evicted)',
    latency: '< 400 ms / pass',
    surface: 'Browser WebGPU & iOS/Android on-demand repair',
  },
  {
    tier: 'Chef-1-Nano',
    params: '2B (1.85B LM + 150M ViT)',
    weights: '1,194 MB (Q4 / INT8)',
    peakRam: '1.37 GB',
    latency: '< 700 ms / pass',
    surface: 'Desktop local studio (3-pass closed loop < 1.8 s)',
  },
  {
    tier: 'Chef-1-Pro',
    params: '4B (3.70B LM + 300M ViT)',
    weights: '2,387 MB (Q4 / INT8)',
    peakRam: '2.68 GB',
    latency: '< 1.1 s / pass',
    surface: 'Flagship studio critic & ColorCritiqueBench research model',
  },
]

export const CHEF_AUDIT_AXES = [
  {
    id: 'skin_tones',
    num: '01',
    name: 'Skin Tones',
    status: 'defect',
    severity: 0.72,
    grounding: 'MST 1–10 OKLCH hue corridor [40°, 82°], |Δh_native|, MST 7–10 shadow cyan bleed (< 0.015)',
    objective: 'Ashy cyan or corpse-green dark skin; sunburned magenta clipping.',
    subjective: 'Warm golden vs. neutral rosy portrait bias, or deliberate stylized override.',
    evidence: 'MST-08 cheek shadows absorbed 0.029 OKLab cyan chroma (> 0.015 limit); hue drifted +11.4 deg.',
    patch: '{ "op": "set", "node_id": "node_skin_corridor", "param_path": "params.shadow_tint_rejection", "value": 0.78 }',
  },
  {
    id: 'foliage_and_greens',
    num: '02',
    name: 'Foliage & Greens',
    status: 'ok',
    severity: 0.08,
    grounding: 'Masked foliage OKLCH hue (118°–155° organic pine/olive vs. < 110° neon yellow-green)',
    objective: 'Radioactive fluorescent grass/leaves or grey-brown desaturated sludge.',
    subjective: 'Cool emerald woodland vs. warm Kodak autumn olive.',
    evidence: 'Foliage sits cleanly at 136° muted pine-olive with balanced luminance density.',
    patch: 'No patch required — axis within craft corridor.',
  },
  {
    id: 'skies_and_blues',
    num: '03',
    name: 'Skies & Blues',
    status: 'ok',
    severity: 0.12,
    grounding: 'Masked sky gradient smoothness (dE/px), 8-bit banding score, ACES 1.x purple/cyan clip skew',
    objective: 'Posterized sky banding, neon cyan clipping, blue-to-purple LED inversion.',
    subjective: 'Deep teal-cyan cinema sky vs. crisp cobalt daylight.',
    evidence: 'Smooth continuous zenith transition; zero 8-bit contour banding or purple LED skew.',
    patch: 'No patch required — axis within craft corridor.',
  },
  {
    id: 'hdr_and_highlight_rolloff',
    num: '04',
    name: 'HDR & Highlight Roll-Off',
    status: 'warn',
    severity: 0.38,
    grounding: '15-stop neutral shoulder slope, clipped pixel %, chroma compression near white cusp',
    objective: 'Hard digital clipping, solarization folds (dL/dEV < 0), magenta highlight fringes.',
    subjective: 'Long buttery photochemical shoulder vs. crisp modern HDR punch.',
    evidence: 'Practical streetlamp shoulder slightly abrupt at +2.6 EV; relaxing shoulder knee smooths specular transition.',
    patch: '{ "op": "set", "node_id": "node_hd_curve", "param_path": "params.shoulder_knee_ev", "value": 2.9 }',
  },
  {
    id: 'shadow_density_and_black_floor',
    num: '05',
    name: 'Shadow Density & Black Floor',
    status: 'ok',
    severity: 0.10,
    grounding: 'Black-floor ACEScct (P0.5), shadow texture variance, shadow split-tone chroma',
    objective: 'Crushed featureless mud (L_ok < 0.01 on lit detail) or milky grey noise wash.',
    subjective: 'Deep 2383 theatrical blacks vs. matte lifted vintage toe.',
    evidence: 'Anchored Dmax floor at 0.068 ACEScct preserving wet pavement micro-texture.',
    patch: 'No patch required — axis within craft corridor.',
  },
  {
    id: 'tonal_depth_and_separation',
    num: '06',
    name: 'Tonal Depth & Separation',
    status: 'warn',
    severity: 0.32,
    grounding: 'Subject-vs-background key delta ΔEV_fg-bg, midtone local contrast, atmospheric depth',
    objective: 'Flat muddy midtones where subject disappears into cluttered background.',
    subjective: 'High-contrast theatrical pop vs. soft low-contrast pastel.',
    evidence: 'Background luminance sits -0.15 EV below subject; subtle -0.25 EV drop adds natural 3D depth (~35% subjective preference).',
    patch: '{ "op": "set", "node_id": "node_bg_atmosphere", "param_path": "params.exposure_ev", "value": -0.35 }',
  },
  {
    id: 'color_harmony_and_split_balance',
    num: '07',
    name: 'Color Harmony & Split Balance',
    status: 'ok',
    severity: 0.14,
    grounding: '5-swatch OKLab palette geometry, neutral-axis unintended fluorescent cast',
    objective: 'Accidental muddy green cast across neutrals and skin.',
    subjective: 'Bold complementary split vs. restrained naturalistic neutrality.',
    evidence: 'Cohesive complementary sodium-amber vs. cyan-slate palette geometry.',
    patch: 'No patch required — axis within craft corridor.',
  },
  {
    id: 'scene_intent_and_lighting_fidelity',
    num: '08',
    name: 'Scene Intent & Lighting Fidelity',
    status: 'ok',
    severity: 0.05,
    grounding: 'Illuminant bimodality |mired(P85) - mired(P15)|, key class, intentional rule-break detection',
    objective: 'Sunset Kill (cooling golden hour to grey) or brightening low-key noir into flat daylight.',
    subjective: 'Explicitly detects and protects deliberate creative rule-breaks (20% hard-negative training).',
    evidence: 'Bimodal practical tungsten vs. night ambient detected (68 mired); Sunset Lock preserved original lighting intent.',
    patch: 'Intentional low-key exposure (-0.45 EV) preserved — DO NOT BRIGHTEN.',
  },
  {
    id: 'optical_and_edge_hygiene',
    num: '09',
    name: 'Optical & Edge Hygiene',
    status: 'ok',
    severity: 0.06,
    grounding: '200% hair/subject boundary gradient discontinuity, mask spill, video ΔE flicker',
    objective: 'Curly-hair glowing halos, waxy over-smoothed skin, video flicker > 0.8 ΔE.',
    subjective: 'Fine 35mm vs. heavy 16mm grain texture scale.',
    evidence: 'Fast Guided Filter × OKLab Product Gate shows 0 hair halos at 200% magnification.',
    patch: 'No patch required — axis within craft corridor.',
  },
  {
    id: 'contextual_verdict_and_disagreement',
    num: '10',
    name: 'Contextual Verdict & Pluralism',
    status: 'plural',
    severity: 0.28,
    grounding: 'Calibrated confidence + objective pass flag + predicted colorist disagreement rate',
    objective: 'Separates >95%-consensus craft repair from ~30–50% stylistic disagreement.',
    subjective: 'Never collapses creative taste to a single opaque 0–100 score.',
    evidence: 'MST-08 cyan shadow fix = >95% consensus objective repair; deeper background drop = stylistic option (~35% disagreement).',
    patch: 'Emits minimal 2-node objective repair patch; flags optional stylistic delta separately.',
  },
]

export const UNICONVERT_LOG_CURVES = [
  { name: 'ARRI LogC4', grey18: '0.278396', toe: 'C¹ linear (E < -0.018057)', formula: '(log2(2231.8263·E + 64) - 6) / 14 · (928/1023) + 95/1023' },
  { name: 'RED Log3G10 (v2)', grey18: '0.333333', toe: 'Mirrored sign (x < -0.01)', formula: '0.224282 · log10((x + 0.01) · 155.975327 + 1)' },
  { name: 'Sony S-Log3', grey18: '0.410557', toe: 'C¹ linear (x < 0.01125)', formula: '(420 + 261.5 · log10((x + 0.01) / 0.19)) / 1023' },
  { name: 'ACEScct (S-2016-001)', grey18: '0.413588', toe: 'C¹ linear (x ≤ 0.0078125)', formula: '(log2(x) + 9.72) / 17.52' },
  { name: 'Apple Log', grey18: '0.488272', toe: 'C¹ quadratic (R < 0.01)', formula: '0.08550479 · log2(R + 0.00964052) + 0.69336945' },
]

export const GPU_KERNEL_BENCHMARKS = [
  { label: 'Un-specialized 14-Node Uber Shader (4K)', ms: 31.48, fps: '31.8 FPS', detail: 'Dynamic loop + register spill', highlight: false },
  { label: 'Naive 14-Pass Unfused VRAM Floor (Zero ALU)', ms: 12.40, fps: '80.6 FPS', detail: '1,858 MB DRAM traffic/frame', highlight: false },
  { label: 'cook_mega_fused · 10-Node Theatrical (4K)', ms: 6.66, fps: '150.1 FPS', detail: 'max 0.10894 ΔE2000 · 120Hz safe', highlight: true },
  { label: 'cook_mega_fused · Silver Noir ENR (4K)', ms: 2.54, fps: '394.3 FPS', detail: 'max 0.10099 ΔE2000 · 132.7 MB', highlight: true },
  { label: 'cook_mega_fused · Editorial Portrait (4K)', ms: 2.40, fps: '416.6 FPS', detail: 'max 0.07269 ΔE2000 · beats static LUT', highlight: true },
]

export const PHASE0_GATES = [
  {
    gate: 'G0.1',
    name: 'WebGPU Silicon Parity & 4K Speed',
    status: 'PASS',
    headline: '2.40–6.66 ms @ 4K · max 0.10894 ΔE2000',
    details:
      'Live Apple M1 Pro metal-3 hardware timestamp benchmarks across 5,000 ACEScct patches: 14.0× VRAM bandwidth collapse (1,858 MB -> 132.7 MB), 37 µs sight_reduce.wgsl telemetry, and 0.388 ms 64-tile contact atlas.',
  },
  {
    gate: 'G0.2',
    name: 'Multi-Frame Cinema Identifiability',
    status: 'PASS',
    headline: '1.85 ΔE2000 / 0.70% leak (8.42× vs K=1)',
    details:
      'Tested on 20 films (NVIDIA L40S): extracting a .cook look across K=15 distinct scenes eliminates scene-albedo confusion, slashing error from 15.58 ΔE / 27.6% wall leak (single frame) down to 1.85 ΔE / 0.70% leak.',
  },
  {
    gate: 'G0.3',
    name: 'Stage 0B Sunset Lock & WB Rescue',
    status: 'PASS',
    headline: '6/6 cases + 6 CC0 plates verified',
    details:
      'Preserves authentic bimodal golden-hour and tungsten practical lighting while rescuing genuinely misbalanced single-illuminant shots without washing out mood.',
  },
  {
    gate: 'G0.4',
    name: 'Zero-Halo Matting & 60fps Stability',
    status: 'PASS',
    headline: '98.08% halo cut · 0.00352 ΔE flicker',
    details:
      'Fast Guided Filter (r=16, ε=1e-3) × OKLab product gate removes curly-hair halo artifacts while scene-cut-reset EMA achieves 0.00352 ΔE intra-shot flicker and exact 1-frame cut snap at 60fps.',
  },
  {
    gate: 'G0.5',
    name: 'Stratified 100-Film Extraction & Hygiene',
    status: 'PASS',
    headline: '90/100 PASS · 0 leakage violations',
    details:
      'Stratified extraction across 8 color strata and 4 cinema eras at $1.38 per 1,000 films, verified with fail-closed Zone-3 export sanitization (0 violations across 133 public artifacts).',
  },
  {
    gate: 'G0.6',
    name: 'Blind Founder Eye-Test & Host Exports',
    status: 'PASS',
    headline: '14 .cook / 1 .cube / 5 tie · 20/20 exports',
    details:
      'Blind A/B wipe evaluation across 20 ARRI LogC3, Apple Log, 32-bit EXR, and 60fps torture plates (19/20 wins+ties for .cook) with 20/20 verified exports across .dctl, .xmp, .clf, and .cube.',
  },
]
