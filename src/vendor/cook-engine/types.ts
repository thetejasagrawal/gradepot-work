/**
 * Strict TypeScript schema types for Gradepot `.cook` v0.1.0 & v0.1.1.
 * Aligned verbatim with `20-gradepot/spec/cook-v0.1.schema.json` + v0.1.1 additive extensions.
 */

export type Vec3 = [number, number, number];
export type Matrix3x3 = [Vec3, Vec3, Vec3];
export type CurvePoint = [number, number];

export type OperatorClass = 'point_color' | 'semantic_mask' | 'spatial_optical';

export type NodeStage =
  | 'primary'
  | 'film_chemistry'
  | 'color_sculpt'
  | 'semantic'
  | 'optical_physics'
  | 'finishing';

export type SemanticMaskClass =
  | 'skin'
  | 'skin_face'
  | 'skin_body'
  | 'face'
  | 'hair'
  | 'subject_foreground'
  | 'background'
  | 'depth_near'
  | 'depth_far'
  | 'sky'
  | 'foliage'
  | 'water'
  | 'practical_lights'
  | 'wardrobe'
  | 'architecture';

export type DRTModel =
  | 'ACES_2.0_CAM'
  | 'OpenDRT_v1'
  | 'OpenDRT_v1.1'
  | 'AgX_Base'
  | 'AgX_Punchy'
  | 'Kodak_2383_PFE'
  | 'PassThrough';

export type TargetDisplay =
  | 'Rec709_100nit_2.4'
  | 'sRGB_100nit'
  | 'DisplayP3_100nit'
  | 'Rec2020_PQ_1000nit'
  | 'Rec2020_HLG_1000nit';

export type InputIDT =
  | 'auto_from_metadata'
  | 'Camera_RAW_Linear'
  | 'ARRI_LogC4_AWG4'
  | 'ARRI_LogC3_AWG3'
  | 'RED_Log3G10_RWG'
  | 'Sony_SLog3_SGamut3Cine'
  | 'Apple_Log_Rec2020'
  | 'Apple_Log2_Rec2020'
  | 'Canon_CLog2_CGamut'
  | 'Panasonic_VLog_VGamut'
  | 'Nikon_NLog'
  | 'Fujifilm_FLog2'
  | 'ACEScct'
  | 'Rec709_Display_Inverse_EOTF'
  | 'sRGB_Display_Inverse_EOTF'
  | 'DisplayP3_Display_Inverse_EOTF';

export type RecommendedPlateClass =
  | 'nocturnal_neon'
  | 'chiaroscuro_noir'
  | 'golden_portrait'
  | 'high_dr_daylight'
  | 'studio_editorial'
  | 'monochrome_contrast';

export interface AdaptiveBinding {
  param_path: string;
  solver_signal:
    | 'exposure_pivot_delta_ev'
    | 'wb_residual_mired'
    | 'skin_hue_correction_deg'
    | 'skin_chroma_scale'
    | 'melanin_shadow_attenuation'
    | 'melanin_shadow_luma_preserve'
    | 'highlight_knee_scale'
    | 'bg_separation_delta_ev'
    | 'continuity_luma_delta_ev';
  gain: number;
  clamp?: [number, number];
}

export interface NodeBase {
  id: string;
  stage: NodeStage;
  operator_class?: OperatorClass;
  label: string;
  enabled: boolean;
  opacity: number;
  blend_mode?: 'normal' | 'luminosity' | 'color' | 'screen' | 'soft_light';
  working_space_override?: 'ACES2065-1' | 'ACEScg' | 'ACEScct' | 'OKLCH' | 'Linear_AP1' | null;
  inputs?: string[];
  mask_ref?: string | null;
  rationale: string;
  adaptive_bindings?: AdaptiveBinding[];
}

export interface PrimaryExposureBalanceNode extends NodeBase {
  type: 'primary_exposure_balance';
  params: {
    exposure_ev: number;
    contrast: number;
    pivot_cct: number;
    temp_mired?: number;
    tint_duv?: number;
    lift_rgb?: Vec3;
    gamma_rgb?: Vec3;
    gain_rgb?: Vec3;
    offset_rgb?: Vec3;
  };
}

export interface ToneCurveNode extends NodeBase {
  type: 'tone_curve';
  params: {
    curve_model: 'parametric_hd' | 'monotonic_spline_cct';
    toe_strength?: number;
    toe_length_ev?: number;
    shoulder_strength?: number;
    shoulder_knee_ev?: number;
    gamma_slope?: number;
    black_floor_cct?: number;
    white_ceiling_cct?: number;
    spline_luma?: CurvePoint[];
    spline_r?: CurvePoint[];
    spline_g?: CurvePoint[];
    spline_b?: CurvePoint[];
  };
}

export interface FilmNegativePrintNode extends NodeBase {
  type: 'film_negative_print';
  params: {
    negative_stock_model: string;
    print_stock_model: string;
    density_crosstalk_matrix: Matrix3x3;
    dye_density_rgb?: Vec3;
    print_gamma: number;
    dmax_density: number;
    dmin_base_tint_rgb?: Vec3;
    interlayer_inhibition?: number;
  };
}

export interface ColorMatrix3x3Node extends NodeBase {
  type: 'color_matrix_3x3';
  params: {
    matrix: Matrix3x3;
    preserve_neutral: boolean;
  };
}

export interface TetrahedralWarpNode extends NodeBase {
  type: 'tetrahedral_warp';
  params: {
    red: Vec3;
    yellow: Vec3;
    green: Vec3;
    cyan: Vec3;
    blue: Vec3;
    magenta: Vec3;
    black?: Vec3;
    white?: Vec3;
  };
}

export interface SubtractiveSaturationNode extends NodeBase {
  type: 'subtractive_saturation';
  params: {
    global_sat: number;
    density_weight: number;
    vibrance_rolloff?: number;
    hue_density_weights?: {
      red?: number;
      yellow?: number;
      green?: number;
      cyan?: number;
      blue?: number;
      magenta?: number;
    };
  };
}

export interface SplitToneNode extends NodeBase {
  type: 'split_tone';
  params: {
    shadow_hue_oklch_deg: number;
    shadow_chroma: number;
    midtone_hue_oklch_deg?: number;
    midtone_chroma?: number;
    highlight_hue_oklch_deg: number;
    highlight_chroma: number;
    balance_pivot_cct: number;
    crossover_softness?: number;
    protect_deep_blacks?: number;
  };
}

export interface HslQualifierCurvesNode extends NodeBase {
  type: 'hsl_qualifier_curves';
  params: {
    hue_vs_hue_deg?: CurvePoint[];
    hue_vs_sat_scale?: CurvePoint[];
    hue_vs_lum_shift?: CurvePoint[];
    lum_vs_sat_scale?: CurvePoint[];
    sat_vs_sat_scale?: CurvePoint[];
  };
}

export interface GaussianColorRegion {
  label: string;
  center: Vec3;
  sigma: Vec3;
  delta: Vec3;
  weight: number;
}

export interface GaussianColorRegionsNode extends NodeBase {
  type: 'gaussian_color_regions';
  params: {
    space: 'OKLab' | 'OKLCH';
    regions: GaussianColorRegion[];
  };
}

export interface SemanticLayerNode extends NodeBase {
  type: 'semantic_layer';
  params: {
    target_mask_ref: string;
    exposure_ev?: number;
    contrast?: number;
    temp_mired?: number;
    tint_duv?: number;
    oklch_hue_shift_deg?: number;
    oklch_chroma_scale?: number;
    oklch_lightness_shift?: number;
    atmosphere_haze?: number;
    depth_separation_contrast?: number;
    skin_sheen_specularity?: number;
    shadow_tint_rejection?: number;
    shadow_luma_preserve?: number;
  };
}

export interface OpticalHalationNode extends NodeBase {
  type: 'optical_halation';
  params: {
    threshold_linear: number;
    strength: number;
    radius_pct_height: number;
    scatter_rgb_tint: Vec3;
    secondary_bloom_ratio?: number;
    apply_before_print_curve: boolean;
  };
}

export interface OpticalBloomDiffusionNode extends NodeBase {
  type: 'optical_bloom_diffusion';
  params: {
    threshold_linear: number;
    strength: number;
    radius_pct_height: number;
    contrast_soften?: number;
    warmth_shift?: number;
  };
}

export interface SpectralGrainNode extends NodeBase {
  type: 'spectral_grain';
  params: {
    amount: number;
    size_um_equiv: number;
    roughness: number;
    chroma_noise_ratio: number;
    density_response_weights: {
      shadows: number;
      midtones: number;
      highlights: number;
    };
    temporal_seed_mode: 'per_frame_random' | 'deterministic_frame_hash' | 'static_still';
  };
}

export interface GateWeaveVignetteNode extends NodeBase {
  type: 'gate_weave_vignette';
  params: {
    vignette_ev: number;
    vignette_midpoint: number;
    vignette_roundness: number;
    weave_amplitude_px?: number;
    weave_freq_hz?: number;
    chroma_aberration_px?: number;
  };
}

export type LookNode =
  | PrimaryExposureBalanceNode
  | ToneCurveNode
  | FilmNegativePrintNode
  | ColorMatrix3x3Node
  | TetrahedralWarpNode
  | SubtractiveSaturationNode
  | SplitToneNode
  | HslQualifierCurvesNode
  | GaussianColorRegionsNode
  | SemanticLayerNode
  | OpticalHalationNode
  | OpticalBloomDiffusionNode
  | SpectralGrainNode
  | GateWeaveVignetteNode;

export interface Stage0BSceneBalance {
  enabled: boolean;
  preserve_original_lighting: number;
  illuminant_bimodality_threshold_mired: number;
  exposure_rescue_ev_bounds?: [number, number];
  wb_rescue_mired_bounds?: [number, number];
  noir_key_preservation_floor_ev?: number;
}

export interface SemanticMaskSpec {
  id: string;
  target_class: SemanticMaskClass;
  feather_pct_height: number;
  confidence_min: number;
  required: boolean;
  matting_mode?: 'fast_guided_filter' | 'joint_bilateral' | 'gaussian_legacy';
  guided_radius_px_at_4k?: number;
  guided_eps?: number;
  color_spill_sigma_oklab?: number;
  rim_wrap_px?: number;
  rim_wrap_strength?: number;
}

export interface PlayControl {
  id: string;
  label: string;
  domain: 'skin' | 'background' | 'sky' | 'mood' | 'film_physics' | 'exposure' | 'intensity';
  min: number;
  max: number;
  default: number;
  description?: string;
  bindings: Array<{
    node_id: string;
    param_path: string;
    scale: number;
    offset?: number;
  }>;
}

export interface MalleabilityProfile {
  macro_controls_enabled?: boolean;
  safe_overdrive_max: number;
  morph_compatibility_class: 'universal_acescct' | 'monochrome_bw' | 'stylized_nonlinear';
  lockable_stages?: NodeStage[];
  skin_magnet_default: number;
  sunset_lock_default: number;
}

export interface ThumbnailHint {
  recommended_plate_class: RecommendedPlateClass;
  palette_oklab_5: [Vec3, Vec3, Vec3, Vec3, Vec3];
  palette_hex_5?: [string, string, string, string, string];
  palette_weights_5?: [number, number, number, number, number];
  tone_sparkline_16: number[];
  skin_safe_badge: boolean;
  physical_tag?: string;
}

export interface ParentRecipeLink {
  recipe_id: string;
  weight: number;
  stages_grafted?: NodeStage[];
}

export interface CookRecipe {
  cook_version: '0.1.0' | '0.1.1';
  id: string;
  meta: {
    name: string;
    summary: string;
    authors: Array<{
      name: string;
      role: 'colorist' | 'cinematographer' | 'photographer' | 'researcher' | 'model' | 'community';
      handle?: string;
    }>;
    license: string;
    created_at: string;
    updated_at?: string;
    tags?: string[];
    target_media: 'stills' | 'video' | 'both';
    compatibility?: {
      min_engine_version?: string;
      ocio_v2_exportable?: boolean;
      ocio_v2_6_clf_exportable?: boolean;
      dctl_pure_color_exportable?: boolean;
      xmp_profile_approximable?: boolean;
      requires_spatial_ops?: boolean;
      requires_semantic_masks?: boolean;
    };
  };
  pipeline: {
    scene_linear_space: 'ACES2065-1' | 'ACEScg' | 'Linear_Rec2020_D65';
    working_space: 'ACEScct' | 'ACEScg' | 'DaVinciWideGamut_Intermediate' | 'AgX_Log2';
    working_space_interop_id?: string;
    perceptual_space: 'OKLCH' | 'OKLab' | 'ACES2_JMh' | 'CIELAB';
    middle_grey_linear: number;
    output_transform: {
      drt: DRTModel;
      target_display: TargetDisplay;
      surround?: 'dark' | 'dim' | 'average';
      peak_luminance_nits?: number;
      chroma_compression?: number;
      highlight_desaturation?: number;
      ocio_builtin_transform?: string;
    };
  };
  normalization: {
    default_idt: InputIDT;
    default_idt_interop_id?: string;
    display_referred_fallback: {
      inverse_eotf: 'sRGB_piecewise' | 'BT1886_2.4' | 'ACES_2.0_Inverse_SDR' | 'OpenDRT_Inverse_SDR';
      max_inverse_lift_ev: number;
      highlight_reconstruction_mode: 'none' | 'soft_rolloff_only' | 'neural_headroom_hint';
    };
    auto_anchor: {
      enabled: boolean;
      exposure_anchor: {
        mode: 'none' | 'middle_grey_global' | 'subject_key_weighted' | 'skin_key_anchored';
        target_key_ev: number;
        max_correction_ev: number;
        preserve_intentional_key_bias: number;
      };
      white_balance_anchor: {
        mode: 'none' | 'metadata_as_shot' | 'neutral_grey_world' | 'skin_illuminant_consensus';
        target_cct_kelvin: number;
        target_duv?: number;
        max_shift_mired: number;
        preserve_practical_cast: number;
      };
      dynamic_range_probe?: {
        black_floor_percentile?: number;
        highlight_ceiling_percentile?: number;
        clip_threshold_linear?: number;
      };
    };
    stage_0b_scene_balance?: Stage0BSceneBalance;
  };
  sight_requirements: {
    signals: string[];
    semantic_masks: SemanticMaskSpec[];
    video_temporal: {
      smoothing_mode: 'ema_shot_locked' | 'kalman_keyframe' | 'scene_cut_reset_ema' | 'static_per_clip';
      ema_halflife_sec: number;
      scene_cut_threshold: number;
      max_param_slew_per_sec: number;
      mask_tracking: 'optical_flow_guided' | 'lightweight_video_seg' | 'keyframe_propagated' | 'none';
      flow_occlusion_blend_alpha?: number;
    };
  };
  graph: {
    execution_order: 'serial_array' | 'dag_explicit';
    nodes: LookNode[];
    play_controls?: PlayControl[];
  };
  adaptation: {
    solver_mode: 'deterministic_closed_form' | 'hybrid_neural_residual' | 'strict_manual_lock';
    exposure_pivot_rule: {
      enabled: boolean;
      anchor_signal?: 'subject_key_ev' | 'skin_luma_ev' | 'global_median_ev';
      coupling_alpha: number;
      deadband_ev: number;
      min_ev_clamp: number;
      max_ev_clamp: number;
    };
    skin_protection: {
      enabled: boolean;
      mode: 'relative_undertone_corridor' | 'soft_vectorscope_pull' | 'creative_override_allowed';
      oklch_hue_corridor_deg: [number, number];
      max_hue_drift_from_native_deg: number;
      chroma_ratio_bounds: [number, number];
      melanin_shadow_guard: {
        enabled: boolean;
        ita_threshold_deg: number;
        max_shadow_tint_attenuation: number;
        min_shadow_luma_lift_preservation: number;
        mask_absent_global_fallback_scale?: number;
      };
      user_creative_bias?: {
        warmth_shift_deg?: number;
        richness_chroma_scale?: number;
        sheen_highlight_lift?: number;
      };
    };
    highlight_headroom_rule: {
      enabled: boolean;
      min_shoulder_knee_ev: number;
      max_shoulder_knee_ev: number;
      clip_safety_margin_ev: number;
      desaturate_near_clip: number;
    };
    background_separation_rule: {
      enabled: boolean;
      target_key_delta_ev: number;
      max_bg_chroma_scale: number;
      bg_hue_opponency_strength?: number;
      protect_subject_edge_halo: boolean;
    };
    gamut_guardrail: {
      method: 'ACES2_powerP_constant_hue' | 'OpenDRT_purity_compress' | 'OKLCH_soft_cusp_clip';
      threshold_pct: number;
      limit_pct: number;
      power_p: number;
    };
    continuity_solver: {
      enabled: boolean;
      reference_keyframe_policy?: 'hero_shot_manual' | 'scene_median' | 'rolling_prev_shot';
      max_intershot_luma_delta_ev: number;
      max_intershot_skin_delta_e_ok: number;
      match_weight_exposure?: number;
      match_weight_wb?: number;
      match_weight_contrast?: number;
    };
  };
  intent: {
    emotional_profile: {
      valence: number;
      arousal: number;
      temperature_feel: 'frigid' | 'cool' | 'neutral' | 'warm' | 'scorched' | 'split_warm_cool';
      mood_tags: string[];
      narrative_use_cases?: string[];
    };
    cinematic_lineage?: {
      visual_tradition?: string;
      inspirations?: Array<{
        film_title: string;
        year: number;
        director?: string;
        cinematographer?: string;
        colorist?: string;
        camera_system?: string;
        stock_or_process?: string;
        cited_intent_note: string;
        source_url?: string;
      }>;
    };
    teaching_breakdown: {
      creative_thesis: string;
      key_tradeoffs: string[];
      intentional_rule_breaks?: Array<{
        rule: string;
        reason: string;
        protected_node_id: string;
      }>;
      when_not_to_use?: string[];
    };
  };
  provenance: {
    origin:
      | 'human_authored'
      | 'inverse_extracted'
      | 'ai_adapted'
      | 'hybrid_refined'
      | 'measured_sensitometry';
    rationale_source: 'human_recorded' | 'model_inferred' | 'cited_interview' | 'mixed';
    source_domain:
      | 'scene_referred_raw_log'
      | 'display_referred_rec709_reconstructed'
      | 'analytical_film_physics'
      | 'hybrid';
    confidence: {
      overall: number;
      highlight_extrapolation: number;
      skin_generalization: number;
    };
    parent_recipe_id?: string | null;
    parent_recipe_ids?: ParentRecipeLink[];
    model_id?: string | null;
    revision_history?: Array<{
      timestamp: string;
      actor: string;
      summary: string;
      diff_nodes?: string[];
    }>;
    training_rights: {
      redistributable_open_source: boolean;
      contains_copyrighted_pixels: false;
    };
  };
  malleability_profile?: MalleabilityProfile;
  thumbnail_hint?: ThumbnailHint;
  extensions?: Record<string, Record<string, unknown>>;
}

export interface ActiveSightTelemetry {
  subject_key_ev: number;
  global_median_ev: number;
  p05_ev: number;
  p15_ev: number;
  p50_ev: number;
  p85_ev: number;
  p95_ev: number;
  p995_ev: number;
  highlight_headroom_ev: number;
  clipped_highlight_pct: number;
  severe_highlight_pct: number;
  shadow_crush_pct: number;
  histogram_log2_15: number[];
  scene_cct_k: number;
  scene_mired: number;
  highlight_mired: number;
  neutral_surface_mired: number;
  neutral_surface_frac: number;
  mired_hi: number;
  mired_lo: number;
  illuminant_bimodality_mired: number;
  upper_sky_chroma_ok: number;
  upper_sky_hue_ok: number;
  upper_sky_luma_ratio: number;
  skin_present: boolean;
  skin_coverage: number;
  skin_median_oklab: Vec3;
  skin_native_hue_deg: number;
  skin_median_chroma: number;
  skin_median_luma_ev: number;
  skin_ita_deg: number;
  skin_mst_bucket: number;
  bg_key_ev: number;
  bg_chroma_ok: number;
  is_display_referred: boolean;
}

export interface FeelMacros {
  intensity: number; // 0..2.0 (1.0 default)
  mood_temp_mired: number; // -150..+150
  mood_tint_duv: number; // -0.03..+0.03
  shadow_weight: number; // -1..+1
  highlight_rolloff: number; // 0..1
  print_density: number; // 0..2.0 (1.0 default)
  film_halation: number; // 0..2.0 (1.0 default)
  spectral_grain: number; // 0..2.0 (1.0 default)
  contrast_pivot_ev: number; // -2..+2
  sunset_lock: number; // 0..1 (0.8 stills / 0.3 LOG)
  skin_magnet: number; // 0..1 (0.85 default; 0 = Break the Rule)
}

export interface DirectSemanticOverrides {
  skin_warmth_deg: number; // -15..+15
  skin_richness_scale: number; // 0.6..1.5
  skin_sheen_lift: number; // -0.5..+0.5
  bg_hue_shift_deg: number; // -45..+45 (rim wrap engages >25)
  bg_exposure_ev: number; // -1.2..+0.8
  bg_depth_separation: number; // -0.5..+0.5
  bg_atmosphere_haze: number; // 0..0.6
  sky_density: number; // -0.5..+0.5
}

export interface SolvedFrameUniforms {
  stage0b_exposure_ev: number;
  stage0b_wb_mired: number;
  stage0b_wb_duv: number;
  sunset_lock_engaged: boolean;
  exposure_pivot_delta_ev: number;
  skin_hue_correction_deg: number;
  skin_chroma_scale: number;
  melanin_shadow_attenuation: number;
  melanin_shadow_luma_preserve: number;
  highlight_knee_scale: number;
  bg_separation_delta_ev: number;
  rim_wrap_px: number;
  rim_wrap_strength: number;
}

export interface GoldenParityVector {
  recipe_id?: string;
  recipe?: CookRecipe;
  input_space?: 'ACEScct' | 'AP1_linear' | 'sRGB';
  patches_in: Vec3[];
  patches_expected_srgb: Vec3[];
  skin_masks?: number[];
  bg_masks?: number[];
  tolerance_mean_de2000?: number;
}

export interface ParityReport {
  backend: 'webgpu' | 'cpu_fallback';
  patch_count: number;
  mean_de2000: number;
  p95_de2000: number;
  max_de2000: number;
  pass: boolean;
  frame_4k_ms?: number;
  atlas_64_ms?: number;
}
