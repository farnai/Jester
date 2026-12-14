/**
 * Backend API DTOs & Models for JESTER.
 * Strictly mirrors FastAPI Pydantic responses.
 */

export type VisibilityPolicy = 'public' | 'connections_only' | 'private';

export interface UserResponse {
  id: string;
  email: string | null;
  role: string;
}

export interface ProfileResponse {
  id: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  city: string | null;
  city_id?: string | null;
  current_city_id?: string | null;
  onboarding_step?: number;
  onboarding_completed?: boolean;
  occupation: string | null;
  timezone: string;
  is_discoverable: boolean;
  age?: number | null;
  personality_visibility?: VisibilityPolicy;
  intentions_visibility?: VisibilityPolicy;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpdate {
  display_name?: string;
  first_name?: string;
  last_name?: string;
  avatar_url?: string;
  bio?: string;
  city?: string;
  city_id?: string | null;
  current_city_id?: string | null;
  onboarding_step?: number;
  onboarding_completed?: boolean;
  occupation?: string;
  timezone?: string;
  is_discoverable?: boolean;
  personality_visibility?: VisibilityPolicy;
  intentions_visibility?: VisibilityPolicy;
}

export interface ProfileInitializeRequest {
  first_name?: string;
  last_name?: string;
  avatar_url?: string;
}

export interface InterestItem {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  category_name: string;
  category_slug: string;
  category_icon?: string | null;
  sort_order: number;
  name_ka?: string;
  name_en?: string;
  aliases?: string[];
  category_name_ka?: string;
  category_name_en?: string;
}

export interface InterestsListResponse {
  items: InterestItem[];
}

export interface UserInterestsResponse {
  interest_ids: string[];
}

export interface UserInterestsUpdateRequest {
  interest_ids: string[];
}

export interface PersonalityTraitItem {
  id: string;
  slug: string;
  name: string;
  name_ka: string;
  name_en: string;
  sort_order: number;
}

export interface PersonalityTraitsListResponse {
  items: PersonalityTraitItem[];
}

export interface UserPersonalityTraitsResponse {
  trait_ids: string[];
}

export interface ConnectionIntentionItem {
  id: string;
  slug: string;
  name: string;
  name_ka: string;
  name_en: string;
  icon?: string | null;
  sort_order: number;
}

export interface ConnectionIntentionsListResponse {
  items: ConnectionIntentionItem[];
}

export interface UserConnectionIntentionsResponse {
  intention_ids: string[];
}

export interface PersonPersonalityResponse {
  items: PersonalityTraitItem[];
  visibility: string;
}

export interface PersonIntentionsResponse {
  items: ConnectionIntentionItem[];
  visibility: string;
}

export interface SafeDerivedAstrologyResponse {
  user_id: string;
  sun_sign: string;
  moon_sign: string;
  ascendant_sign: string | null;
  mercury_sign?: string | null;
  venus_sign?: string | null;
  mars_sign?: string | null;
  element_primary: string;
  modality_primary: string;
  source_birth_data_version: number;
  engine_version: string;
  updated_at: string;
}

export interface BirthDataPayload {
  birth_date: string; // YYYY-MM-DD
  birth_time?: string | null; // HH:MM:SS
  birth_time_precision: "exact" | "approximate" | "unknown";
  birth_timezone?: string;
  latitude?: number | null;
  longitude?: number | null;
  place_label?: string | null;
  birth_city_id?: string | null;
  data_version?: number;
}

export interface CitySearchResult {
  city_id: string;
  name: string;
  display_name: string;
  country_name: string;
  country_code: string;
  region: string | null;
}

export interface CitySearchResponse {
  items: CitySearchResult[];
}

export interface CanonicalCity {
  id: string;
  source_id: number;
  country_id: string;
  country_code: string;
  country_name: string;
  name: string;
  name_ascii: string;
  state_or_region: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
  is_major_city: boolean;
  display_name: string;
}

export type ConnectionStatus = "pending" | "accepted" | "declined" | "blocked" | "removed";

export interface ConnectionResponse {
  id: string;
  user_a_id: string;
  user_b_id: string;
  status: ConnectionStatus;
  initiated_by: string;
  blocked_by: string | null;
  created_at: string;
  updated_at: string;
  other_display_name?: string | null;
  other_avatar_url?: string | null;
  other_city?: string | null;
  other_occupation?: string | null;
  other_sun_sign?: string | null;
  common_interests_count?: number;
}

export interface ConnectionTransitionPayload {
  action: "accept" | "decline" | "block" | "unblock" | "remove";
}

export interface Signal {
  type: string;
  category: "harmony" | "attraction" | "communication" | "growth" | "stability" | "notice" | string;
  strength: "low" | "medium" | "high" | string;
  source_aspects: string[];
  label: string;
  importance?: number;
  planet_pair?: string;
  aspect?: string;
  source_aspect?: string;
  rule_id?: string;
  interpretation?: ResolvedInterpretationModel;
}

export interface Dimensions {
  emotional_harmony: number;
  communication: number;
  attraction: number;
  growth_long_term: number;
}

export interface DataQuality {
  time_precision: "exact" | "approximate" | "unknown";
  confidence: number;
  houses_used: boolean;
  ascendant_used: boolean;
}

export interface ConversationStarterDetail {
  text: string;
  contract_id: string;
  category: string;
  source_signal: string;
  asset_id: string;
  variant_key?: string | null;
  selection_mode: string;
}

export interface RelationshipLens {
  id: "friendship" | "collaboration" | "romance" | string;
  title: string;
  unlocked: boolean;
  dynamic_tag: string;
  headline: string | null;
  summary: string | null;
  gate_notice: string | null;
  evidence_highlights: string[];
}

export interface StructuredCompatibilityResponse {
  id: string;
  target_user_id: string;
  score: number;
  dimensions: Dimensions;
  friction_index?: number | null;
  balance_label?: string | null;
  context_lenses?: RelationshipLens[];
  signals: Signal[];
  best_topics: string[];
  conversation_starters: string[];
  conversation_starter_details?: ConversationStarterDetail[];
  data_quality: DataQuality;
  engine_version: string;
  calculated_at: string;
  interpretation?: ResolvedInterpretationModel | null;
  connection_invitation?: ResolvedInterpretationModel | null;
  deep_analysis?: DeepAnalysisPayload | null;
}

export interface ConversationResponse {
  id: string;
  conversation_type: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  other_member_id?: string;
  other_display_name: string | null;
  other_avatar_url: string | null;
}

export interface ConversationInboxResponse {
  id: string;
  other_member_id: string;
  other_display_name: string | null;
  other_avatar_url: string | null;
  last_message: MessageResponse | null;
  unread_count: number;
  updated_at: string;
  last_activity_at: string;
}

export interface MessagePageResponse { items: MessageResponse[]; next_cursor: string | null; }

export interface MessageResponse {
  id: string;
  conversation_id: string;
  sender_user_id: string;
  body: string;
  created_at: string;
}

export interface NotificationResponse {
  id: string;
  user_id: string;
  type?: string;
  notification_type: "connection_request" | "connection_accepted" | "message_received" | "daily_energy" | "system";
  payload: Record<string, any>;
  read_at: string | null;
  created_at: string;
}


export interface ApiError {
  status_code: number;
  error_code: string;
  message: string;
}

// =============================================================================
// Interpretation Architecture V2 & Discovery Smoke Test Types
// =============================================================================

export interface ResolvedInterpretationModel {
  id: string;
  text: string;
  content_status: string;
  language: string;
  content_asset_id?: string;
  asset_id?: string;
  category?: string;
  context?: string;
  locale: string;
  tone?: string;
  persona?: string;
  variant_key?: string;
  title?: string;
  hook?: string;
  source?: string;
  share_quote?: string | null;
}

export interface DailyEnergyArchetype {
  id: string;
  label_ka: string;
  transit: string;
}

export interface ActiveTransitSignal {
  transit_planet: string;
  natal_point: string;
  aspect_type: string;
  actual_distance: number;
  target_angle: number;
  orb_diff: number;
  max_orb: number;
  aspect_strength: number;
  is_applying: boolean;
  transit_retrograde: boolean;
  archetype_id: string;
  ranking_score?: number;
  context_label_ka: string;
}

export interface DailyGuidanceItem {
  label: string;
  detail: string;
}

export interface DailyEnergyResponse {
  date?: string;
  archetype?: string;
  energy_type: string;
  label: string;
  interpretation: ResolvedInterpretationModel | null;
  contract?: Record<string, any>;
  available_archetypes: DailyEnergyArchetype[];
  primary_transit?: ActiveTransitSignal | null;
  supporting_transits?: ActiveTransitSignal[];
  detection_mode?: string;
  explanation?: string;
  do?: string[] | string;
  dont?: string[] | string;
  do_items?: DailyGuidanceItem[];
  dont_items?: DailyGuidanceItem[];
}

export interface SignificantPeriodModel {
  peak_date_iso: string;
  day_name_ka: string;
  transit_label_ka: string;
  aspect_type: string;
  orb_diff: number;
  aspect_strength: number;
  significance_description_ka: string;
}

export interface WeeklyEnergyPreview {
  archetype_id: string;
  archetype_label: string;
  teaser: string;
}

export interface WeeklyEnergyInterpretation {
  archetype: string;
  label: string;
  quote: string;
  theme: string;
  reflection: string;
  focus: string;
}

export interface ActiveWeeklyTransitSignal {
  transit_planet: string;
  natal_point: string;
  aspect_type: string;
  min_orb_diff: number;
  max_orb: number;
  aspect_strength: number;
  peak_datetime_iso: string;
  peak_day_ka: string;
  duration_days: number;
  duration_factor: number;
  transit_retrograde: boolean;
  archetype_id: string;
  ranking_score?: number;
  context_label_ka: string;
}

export interface WeeklyEnergyBasis {
  primary_transit?: ActiveWeeklyTransitSignal | null;
  supporting_transits?: ActiveWeeklyTransitSignal[];
  detection_mode?: string;
  epistemic_astronomy: string;
  epistemic_interpretation: string;
}

export interface WeeklyEnergyResponse {
  period: string;
  iso_year: number;
  iso_week: number;
  week_start: string;
  week_end: string;
  is_unlocked: boolean;
  star_cost: number | null;
  wallet_available: boolean;
  notice: string;
  has_birth_data: boolean;
  preview: WeeklyEnergyPreview;
  interpretation: WeeklyEnergyInterpretation | null;
  significant_periods: SignificantPeriodModel[];
  astrological_basis: WeeklyEnergyBasis | null;
}

export interface WeeklyEnergyUnlockResponse {
  success: boolean;
  already_unlocked: boolean;
  iso_year: number;
  iso_week: number;
  star_cost: number | null;
  balance_after?: number;
  wallet_available: boolean;
  message: string;
}

export interface PersonalLayerUnlockResponse {
  success: boolean;
  already_unlocked: boolean;
  layer_id: string;
  star_cost: number;
  balance_after: number;
  wallet_available: boolean;
  message: string;
}

export interface WalletResponse {
  user_id: string;
  balance: number;
  total_earned: number;
  total_spent: number;
  updated_at: string;
}

export interface WalletTransactionItem {
  id: string;
  amount: number;
  balance_after: number;
  transaction_type: string;
  reference_id: string | null;
  description_ka: string;
  created_at: string;
  metadata?: Record<string, any>;
}

export interface TransactionsListResponse {
  items: WalletTransactionItem[];
  total: number;
}

export interface EntitlementItem {
  id: string;
  item_type: string;
  item_key: string;
  unlocked_at: string;
  expires_at?: string | null;
}

export interface EntitlementsListResponse {
  items: EntitlementItem[];
}

export interface PricingConfigResponse {
  weekly_energy_stars: number;
  personal_layer_stars: number;
  free_features: string[];
}

export interface NatalResolveRequest {
  sun_sign: string;
  moon_sign?: string | null;
  ascendant_sign?: string | null;
  mercury_sign?: string | null;
  venus_sign?: string | null;
  mars_sign?: string | null;
  element_primary?: string | null;
  modality_primary?: string | null;
  locale?: string;
  tone?: string | null;
}

export interface NatalResolveResponseItem {
  dimension: string;
  title: string;
  interpretation: ResolvedInterpretationModel;
  contract?: Record<string, any>;
}

export interface DiscoveryPerson {
  id: string;
  display_name: string;
  age?: number | null;
  city_name?: string | null;
  bio?: string | null;
  city?: string | null;
  occupation?: string | null;
  avatar_url?: string | null;
  photos?: ProfilePhoto[];
  interests?: InterestItem[];
  astrology: {
    sun_sign: string | null;
    moon_sign: string | null;
    ascendant_sign: string | null;
    element_primary: string | null;
    modality_primary: string | null;
  };
  compatibility_score: number | null;
  hook_observation?: ResolvedInterpretationModel | null;
  presence_sign_source?: string | null;
  presence_sign?: string | null;
}

export interface PersonalCatalogItem {
  id: string;
  point?: string;
  sign?: string;
  label: string;
  sign_badge?: string;
  text?: string | null;
  share_quote?: string | null;
  is_locked?: boolean;
  aspect?: string;
  orb?: number;
  body1?: string;
  body2?: string;
  is_applying?: boolean;
}

export interface PersonalCatalogLayer {
  layer_id: string;
  number: number;
  title: string;
  subtitle: string;
  summary: string;
  is_locked: boolean;
  star_cost?: number | null;
  topics: string[];
  items: PersonalCatalogItem[];
}

export interface PersonalCatalogResponse {
  has_data: boolean;
  data_quality: {
    has_birth_data: boolean;
    has_exact_time: boolean;
    missing_fields: string[];
    birth_time_precision?: string;
    place_label?: string;
  };
  layers: PersonalCatalogLayer[];
}

export interface ComparePreviewRequest {
  target_user_id: string;
  source_user_id?: string | null;
  locale?: string;
  tone?: string | null;
  scoring_version?: "v1" | "v2";
}

export interface DiscoveryDeckPerson extends DiscoveryPerson {
  photos: ProfilePhoto[];
  interests: InterestItem[];
  common_interest_ids: string[];
  same_city: boolean;
  connection_id: string | null;
  connection_state: 'none' | 'pending_out' | 'pending_in' | 'accepted';
  compatibility_dimensions?: Dimensions | null;
  friendship_tag?: string | null;
}
export interface DiscoveryPageResponse {
  items: DiscoveryDeckPerson[];
  next_cursor: string | null;
}

export interface DeepAnalysisBlock {
  interpretation_id: string;
  dimension: string;
  resolved_text: string;
  share_quote?: string | null;
  evidence_aspects: string[];
  content_status: string;
  content_asset_id?: string;
  tone: string;
}

export interface DeepAnalysisPayload {
  primary_interpretation: ResolvedInterpretationModel;
  blocks: DeepAnalysisBlock[];
  overall_score: number;
  data_confidence: number;
  title?: string;
  summary?: string;
  core_dynamic?: {
    headline: string;
    text: string;
  };
}

export interface ComparePreviewResponse {
  source_user_id: string;
  target_user_id: string;
  score: number;
  dimensions: {
    emotional_harmony: number;
    communication: number;
    attraction: number;
    growth_long_term: number;
  };
  friction_index?: number | null;
  balance_label?: string | null;
  context_lenses?: RelationshipLens[];
  signals: Signal[];
  interpretation: ResolvedInterpretationModel;
  connection_invitation?: ResolvedInterpretationModel;
  best_topics: string[];
  conversation_starters: string[];
  conversation_starter_details?: ConversationStarterDetail[];
  data_quality: {
    confidence: number;
    time_precision: string;
    houses_used: boolean;
    ascendant_used: boolean;
  };
  deep_analysis: DeepAnalysisPayload;
  engine_version: string;
  calculated_at: string;
}

// =============================================================================
// Inspector Data Types
// =============================================================================

export interface InspectorBatchSummary {
  stem: string;
  filename: string;
  count: number;
  domains: string[];
  surfaces: string[];
}

export interface InspectorSummary {
  expected_frozen_assets: number;
  actual_frozen_assets: number;
  status: "OK" | "MISMATCH";
  note: string;
  batches: InspectorBatchSummary[];
  section_counts: {
    natal: number;
    synastry: number;
    discovery: number;
    connection: number;
    chat: number;
    daily_energy: number;
  };
}

export interface InspectorSynastryItem {
  trigger: string;
  planet_a: string;
  planet_b: string;
  aspect: string;
  rule_id: string;
  canonical_rule: string;
  is_canonical_primary: boolean;
  signal: string;
  category: string;
  default_strength: string;
  label: string;
  contract_id: string;
  contract_meaning: {
    type: string;
    intensity: string;
    human_meaning: string[];
  };
  why_asset: any | null;
  us_assets: any[];
  connection_invitations: any[];
  conversation_starters: any[];
  causal_chain: string[];
  integrity_status: "OK" | "UNRESOLVED";
}

export interface InspectorNatalSection {
  key: string;
  planet: string;
  source: string;
  semantic_domain: string;
  description: string;
  firewall_rules?: string;
  firewall_violations?: Array<{ asset_id: string; word: string }>;
  firewall_status?: string;
  batch_name: string;
  count: number;
  assets: any[];
}

export interface InspectorDiscoveryItem {
  asset_id: string;
  sign: string;
  source: string;
  mode: string;
  interpretation_id: string;
  category: string;
  text: string;
  raw: any;
}

export interface InspectorConnectionItem {
  asset_id: string;
  interpretation_id: string;
  category: string;
  variant_key?: string;
  source_category_mapping: string;
  selection_mode: string;
  text: string;
  raw: any;
}

export interface InspectorChatItem {
  asset_id: string;
  interpretation_id: string;
  category: string;
  variant_key?: string;
  source_signal: string;
  selection_mode: string;
  text: string;
  raw: any;
}

export interface InspectorDailyEnergyCentralizedSpec {
  engine_source: string;
  detection_mode: string;
  trigger_pairs: string[];
  key_bodies: Array<{ body: string; max_orb: number; transit_weight?: number; weight?: number }>;
  aspect_types: string[];
  applying_multiplier: number;
  evidence_notice: string;
}

export interface InspectorDailyEnergyTagItem {
  tag_id: string;
  archetype_id: string;
  archetype_name: string;
  index: number;
  text_ka: string;
  text_en: string;
}

export interface InspectorDailyEnergyNarrativeAsset {
  asset_id: string;
  interpretation_id: string;
  archetype_id: string;
  archetype_name: string;
  locale: string;
  tone: string;
  persona?: string;
  variant_key: string;
  text: string;
  status: string;
  source?: string;
}

export interface InspectorDailyEnergyArchetype {
  id: string;
  name: string;
  description: string;
  contract_id: string;
  narrative_ka: string;
  narrative_en?: string;
  qa_status: string;
  do_tags: string[];
  dont_tags: string[];
  do_tags_ka: string[];
  dont_tags_ka: string[];
  centralized_spec: InspectorDailyEnergyCentralizedSpec;
  technical_evidence: {
    transit_body: string;
    natal_body: string;
    aspect: string;
    max_orb: number;
    aspect_strength: number;
    ranking_score: number;
    archetype_id: string;
    detection_mode: string;
    evidence_status: string;
    is_centralized_spec?: boolean;
    orb_diff?: number;
    is_applying?: boolean;
    transit_retrograde?: boolean;
  };
  is_neutral_case: boolean;
}

export interface InspectorIntegrityReport {
  overall_status: string;
  synastry_rules_total: number;
  synastry_canonical_unique: number;
  synastry_unresolved_count: number;
  synastry_unresolved_rules: string[];
  mars_semantic_firewall: string;
  discovery_signs_coverage: string;
  connection_categories_coverage: string;
  chat_starters_coverage: string;
  daily_energy_archetypes_coverage: string;
}

export interface InspectorDataResponse {
  summary: InspectorSummary;
  synastry_pipeline: InspectorSynastryItem[];
  synastry_verdicts_and_notice: any[];
  natal_sections: InspectorNatalSection[];
  discovery_items: InspectorDiscoveryItem[];
  connection_items: InspectorConnectionItem[];
  chat_items: InspectorChatItem[];
  daily_energy: {
    archetypes: InspectorDailyEnergyArchetype[];
    interpretation_assets: InspectorDailyEnergyNarrativeAsset[];
    do_tags: InspectorDailyEnergyTagItem[];
    dont_tags: InspectorDailyEnergyTagItem[];
    neutral_case: {
      detection_mode: string;
      primary_transit: any;
      supporting_transits: any[];
      archetype: string;
      interpretation: string;
      interpretation_en?: string;
      qa_status?: string;
      do_ka: string[];
      dont_ka: string[];
      do_en: string[];
      dont_en: string[];
      technical_note: string;
      centralized_spec?: InspectorDailyEnergyCentralizedSpec;
    };
    summary?: {
      archetypes_count: number;
      interpretation_assets_count: number;
      do_tags_count: number;
      dont_tags_count: number;
      missing_assets_count: number;
    };
  };
  integrity: InspectorIntegrityReport;
}

export interface ProfilePhoto {
  id: string;
  position: number;
  is_primary: boolean;
  url: string;
  is_legacy: boolean;
}

export interface PersonInterests {
  items: InterestItem[];
  common_interest_ids: string[];
}

// =============================================================================
// JesterAI Gateway Types (JST-007)
// =============================================================================

export interface AiDailyContextInput {
  date?: string;
  label?: string;
  observation?: string;
}

export interface AiSurfaceContextInput {
  surface: string;
  title?: string;
  summary?: string;
  target_user_id?: string;
  target_name?: string;
  shared_interests?: string[];
}

export interface AiUsageInfo {
  remaining_free_questions: number;
  is_paid_user: boolean;
  gift_available: boolean;
  gift_claimed: boolean;
  gift_questions_amount?: number;
  paid_credits?: number;
  promo_gift_enabled?: boolean;
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
  latency_ms?: number | null;
}

export interface AiChatRequest {
  message: string;
  conversation_id?: string;
  idempotency_key?: string;
  daily_context?: AiDailyContextInput;
  surface_context?: AiSurfaceContextInput;
}

export interface AiChatResponse {
  conversation_id: string;
  response: string;
  model: string;
  provider: string;
  usage?: AiUsageInfo | null;
}

export interface AiQuotaResponse {
  user_id: string;
  remaining_free_questions: number;
  is_paid_user: boolean;
  allowed: boolean;
  gift_available: boolean;
  gift_claimed: boolean;
  gift_questions_amount: number;
  paid_credits?: number;
  promo_gift_enabled?: boolean;
  wallet_balance?: number;
  pack_stars_cost?: number;
  pack_questions_amount?: number;
  stars_spent?: number;
}

export interface AiMessageItem {
  role: string;
  content: string;
}

export interface AiConversationHistoryResponse {
  conversation_id: string;
  messages: AiMessageItem[];
}

// =============================================================================
// Support, Moderation Reports & Account Deletion Types (JST-010)
// =============================================================================

export type ReportTargetType = "profile" | "message" | "conversation" | "other";

export type ReportReasonCategory =
  | "harassment"
  | "spam"
  | "impersonation"
  | "inappropriate_content"
  | "underage_concern"
  | "other";

export interface UserReportCreate {
  reported_user_id?: string | null;
  target_type?: ReportTargetType;
  target_id?: string | null;
  reason_category: ReportReasonCategory;
  details?: string | null;
  also_block?: boolean;
}

export interface UserReportResponse {
  id: string;
  reporter_id: string;
  reported_user_id?: string | null;
  target_type: ReportTargetType;
  target_id?: string | null;
  reason_category: ReportReasonCategory;
  details?: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  blocked_target?: boolean;
  created_at: string;
  updated_at: string;
}

export interface AccountDeletionRequestResponse {
  id: string;
  user_id: string;
  reason?: string | null;
  status: "pending" | "cancelled" | "processed";
  requested_at: string;
  cancelled_at?: string | null;
  updated_at: string;
}

export interface AccountDeletionStatusResponse {
  has_pending_request: boolean;
  request: AccountDeletionRequestResponse | null;
}

