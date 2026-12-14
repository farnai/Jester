import { ApiClientError, apiRequest } from "./client";
import { CONFIG } from "../config";
import { supabase } from "../realtime/supabase";
import {
  BirthDataPayload,
  ComparePreviewRequest,
  ComparePreviewResponse,
  ConnectionResponse,
  ConnectionTransitionPayload,
  ConversationResponse,
  ConversationInboxResponse,
  MessagePageResponse,
  DailyEnergyResponse,
  DiscoveryPerson,
  MessageResponse,
  NatalResolveRequest,
  NatalResolveResponseItem,
  NotificationResponse,
  ProfileResponse,
  ProfileUpdate,
  ProfileInitializeRequest,
  SafeDerivedAstrologyResponse,
  StructuredCompatibilityResponse,
  UserResponse,
  InspectorDataResponse,
  CanonicalCity,
  CitySearchResponse,
  InterestsListResponse,
  UserInterestsResponse,
  ProfilePhoto,
  PersonInterests,
  DiscoveryPageResponse,
  PersonalCatalogResponse,
  WeeklyEnergyResponse,
  WeeklyEnergyUnlockResponse,
  PersonalLayerUnlockResponse,
  WalletResponse,
  TransactionsListResponse,
  EntitlementsListResponse,
  PricingConfigResponse,
  PersonalityTraitsListResponse,
  UserPersonalityTraitsResponse,
  PersonPersonalityResponse,
  ConnectionIntentionsListResponse,
  UserConnectionIntentionsResponse,
  PersonIntentionsResponse,
  AiChatRequest,
  AiChatResponse,
  AiQuotaResponse,
  AiConversationHistoryResponse,
  UserReportCreate,
  UserReportResponse,
  AccountDeletionRequestResponse,
  AccountDeletionStatusResponse,
} from "./types";

export const API = {
  discovery: {
    people: (filters: { q?: string; city_id?: string; shared_only?: boolean; interest_id?: string; after?: string; order?: 'id' | 'newest'; limit?: number }, signal?: AbortSignal) => {
      const params = new URLSearchParams({ limit: String(filters.limit || 12) });
      Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
      return apiRequest<DiscoveryPageResponse>(`/v1/discovery/people?${params}`, { signal });
    },
  },
  // Users & Identity
  users: {
    getMe: () => apiRequest<UserResponse>("/v1/users/me"),
  },

  // Profiles
  profiles: {
    photos: (owner: string) => apiRequest<ProfilePhoto[]>(`/v1/profiles/${owner}/photos`),
    uploadPhoto: (file: File) => apiRequest<ProfilePhoto[]>('/v1/profiles/me/photos', {
      method: 'POST', body: file, headers: { 'Content-Type': file.type },
    }),
    orderPhotos: (photoIds: string[]) => apiRequest<ProfilePhoto[]>('/v1/profiles/me/photos/order', {
      method: 'PUT', body: JSON.stringify({ photo_ids: photoIds }),
    }),
    deletePhoto: (id: string) => apiRequest<ProfilePhoto[]>(`/v1/profiles/me/photos/${id}`, { method: 'DELETE' }),
    getMyProfile: () => apiRequest<ProfileResponse>("/v1/profiles/me"),
    initializeProfile: (data?: ProfileInitializeRequest) =>
      apiRequest<ProfileResponse>("/v1/profiles/initialize", {
        method: "POST",
        body: data ? JSON.stringify(data) : undefined,
      }),
    updateMyProfile: (data: ProfileUpdate) =>
      apiRequest<ProfileResponse>("/v1/profiles/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    completeOnboarding: () =>
      apiRequest<ProfileResponse>("/v1/profiles/me/complete-onboarding", {
        method: "POST",
      }),
    getProfileById: (profileId: string) =>
      apiRequest<ProfileResponse>(`/v1/profiles/${profileId}`),
  },

  // Astrology & Birth Data (Official /v1/astrology/... namespace)
  astrology: {
    saveOwnBirthData: (data: BirthDataPayload) =>
      apiRequest<SafeDerivedAstrologyResponse>("/v1/astrology/birth-data", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getMySafeAstro: () =>
      apiRequest<SafeDerivedAstrologyResponse>("/v1/astrology/profile/safe-astro"),
    recalculate: () =>
      apiRequest<SafeDerivedAstrologyResponse>("/v1/astrology/profile/recalculate", {
        method: "POST",
      }),
    getPersonSafeAstro: (targetUserId: string) =>
      apiRequest<SafeDerivedAstrologyResponse>(
        `/v1/astrology/people/${targetUserId}/safe-astro`
      ),
    // Direct birth data persistence through Supabase client with owner RLS
    saveBirthData: async (userId: string, data: BirthDataPayload) => {
      let finalBirthTime = data.birth_time && data.birth_time.trim() ? data.birth_time : null;
      let finalPrecision = data.birth_time_precision;
      if (!finalBirthTime) {
        finalBirthTime = null;
        finalPrecision = "unknown";
      } else if (finalPrecision === "unknown") {
        finalBirthTime = null;
      }

      const { error } = await supabase.from("birth_data").upsert({
        user_id: userId,
        birth_date: data.birth_date,
        birth_time: finalBirthTime,
        birth_time_precision: finalPrecision,
        birth_timezone: data.birth_timezone,
        latitude: data.latitude || null,
        longitude: data.longitude || null,
        place_label: data.place_label || null,
        birth_city_id: data.birth_city_id || null,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        throw new Error(error.message);
      }
      // Trigger Swiss Ephemeris recalculation immediately after saving birth data
      return apiRequest<SafeDerivedAstrologyResponse>(
        "/v1/astrology/profile/recalculate",
        { method: "POST" }
      );
    },
    checkHasBirthData: async (userId: string): Promise<boolean> => {
      const { data, error } = await supabase
        .from("birth_data")
        .select("user_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) return false;
      return !!data;
    },
    getBirthData: async (userId: string): Promise<BirthDataPayload | null> => {
      const { data, error } = await supabase
        .from("birth_data")
        .select(
          "birth_date, birth_time, birth_time_precision, birth_timezone, latitude, longitude, place_label, birth_city_id, data_version"
        )
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return data as BirthDataPayload;
    },
    updateBirthData: async (userId: string, partial: Partial<BirthDataPayload>) => {
      const existing = await API.astrology.getBirthData(userId);

      // Determine birth_time
      let finalBirthTime: string | null;
      if (partial.birth_time !== undefined) {
        finalBirthTime = partial.birth_time && partial.birth_time.trim() ? partial.birth_time : null;
      } else {
        finalBirthTime = existing?.birth_time ?? null;
      }

      // Determine precision
      let finalPrecision = partial.birth_time_precision ?? existing?.birth_time_precision;
      if (!finalPrecision) {
        finalPrecision = finalBirthTime ? "exact" : "unknown";
      }

      // Enforce the strict DB check constraint:
      // ((birth_time_precision = 'unknown' AND birth_time IS NULL) OR
      //  (birth_time_precision IN ('exact', 'approximate') AND birth_time IS NOT NULL))
      if (!finalBirthTime) {
        finalBirthTime = null;
        finalPrecision = "unknown";
      } else if (finalPrecision === "unknown") {
        finalBirthTime = null;
      }

      const merged: Record<string, any> = {
        user_id: userId,
        birth_date: partial.birth_date ?? existing?.birth_date,
        birth_time: finalBirthTime,
        birth_time_precision: finalPrecision,
        birth_timezone: partial.birth_timezone ?? existing?.birth_timezone ?? "Asia/Tbilisi",
        latitude: partial.latitude !== undefined ? partial.latitude : existing?.latitude ?? null,
        longitude: partial.longitude !== undefined ? partial.longitude : existing?.longitude ?? null,
        place_label: partial.place_label !== undefined ? partial.place_label : existing?.place_label ?? null,
        birth_city_id: partial.birth_city_id !== undefined ? partial.birth_city_id : existing?.birth_city_id ?? null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("birth_data").upsert(merged);
      if (error) {
        throw new Error(error.message);
      }
      return merged;
    },
  },

  // Interests
  interests: {
    forPerson: (id: string) => apiRequest<PersonInterests>(`/v1/interests/people/${id}`),
    list: () => apiRequest<InterestsListResponse>("/v1/interests"),
    getMyInterests: () => apiRequest<UserInterestsResponse>("/v1/interests/me"),
    setMyInterests: (interestIds: string[]) =>
      apiRequest<UserInterestsResponse>("/v1/interests/me", {
        method: "PUT",
        body: JSON.stringify({ interest_ids: interestIds }),
      }),
  },

  // Personality Traits
  personality: {
    list: () => apiRequest<PersonalityTraitsListResponse>("/v1/personality-traits"),
    getMyTraits: () => apiRequest<UserPersonalityTraitsResponse>("/v1/personality-traits/me"),
    setMyTraits: (traitIds: string[]) =>
      apiRequest<UserPersonalityTraitsResponse>("/v1/personality-traits/me", {
        method: "PUT",
        body: JSON.stringify({ trait_ids: traitIds }),
      }),
    forPerson: (id: string) => apiRequest<PersonPersonalityResponse>(`/v1/personality-traits/people/${id}`),
  },

  // Connection Intentions
  intentions: {
    list: () => apiRequest<ConnectionIntentionsListResponse>("/v1/connection-intentions"),
    getMyIntentions: () => apiRequest<UserConnectionIntentionsResponse>("/v1/connection-intentions/me"),
    setMyIntentions: (intentionIds: string[]) =>
      apiRequest<UserConnectionIntentionsResponse>("/v1/connection-intentions/me", {
        method: "PUT",
        body: JSON.stringify({ intention_ids: intentionIds }),
      }),
    forPerson: (id: string) => apiRequest<PersonIntentionsResponse>(`/v1/connection-intentions/people/${id}`),
  },

  // Connections
  connections: {
    list: () => apiRequest<ConnectionResponse[]>("/v1/connections"),
    create: (targetUserId: string) =>
      apiRequest<ConnectionResponse>("/v1/connections", {
        method: "POST",
        body: JSON.stringify({ target_user_id: targetUserId }),
      }),
    transition: (connectionId: string, action: ConnectionTransitionPayload["action"]) =>
      apiRequest<ConnectionResponse>(`/v1/connections/${connectionId}/transition`, {
        method: "POST",
        body: JSON.stringify({ action }),
      }),
  },

  // Comparisons / Compatibility
  compatibility: {
    compare: (targetUserId: string, scoringVersion: "v1" | "v2" = "v2") =>
      apiRequest<StructuredCompatibilityResponse>("/v1/compare", {
        method: "POST",
        body: JSON.stringify({
          target_user_id: targetUserId,
          scoring_version: scoringVersion,
        }),
      }),
    why: (targetUserId: string, scoringVersion: "v1" | "v2" = "v2") =>
      apiRequest<StructuredCompatibilityResponse>(
        `/v1/people/${targetUserId}/why?scoring_version=${scoringVersion}`
      ),
  },

  // Messaging & Conversations
  conversations: {
    list: () => apiRequest<ConversationInboxResponse[]>('/v1/conversations'),
    messagePage: (conversationId: string, before?: string, signal?: AbortSignal) =>
      apiRequest<MessagePageResponse>(`/v1/conversations/${conversationId}/messages/page?limit=30${before ? `&before=${encodeURIComponent(before)}` : ''}`, { signal }),
    markRead: (conversationId: string, last_read_message_id: string) =>
      apiRequest<{ status: string; unread_count: number }>(`/v1/conversations/${conversationId}/read`, { method: 'PATCH', body: JSON.stringify({ last_read_message_id }) }),
    get: (conversationId: string) =>
      apiRequest<ConversationResponse>(`/v1/conversations/${conversationId}`),
    createOrGetDirect: (targetUserId: string) =>
      apiRequest<ConversationResponse>("/v1/conversations", {
        method: "POST",
        body: JSON.stringify({ target_user_id: targetUserId }),
      }),
    listMessages: (conversationId: string) =>
      apiRequest<MessageResponse[]>(`/v1/conversations/${conversationId}/messages`),
    sendMessage: (conversationId: string, body: string, client_nonce?: string) =>
      apiRequest<MessageResponse>(`/v1/conversations/${conversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body, client_nonce }),
      }),
  },

  // Notifications
  notifications: {
    list: () => apiRequest<NotificationResponse[]>("/v1/notifications"),
    markRead: (notificationId: string) =>
      apiRequest<NotificationResponse>(`/v1/notifications/${notificationId}/read`, {
        method: "PATCH",
      }),
  },

  // Interpretation Architecture V2 & Content Exposure
  interpretations: {
    getDailyEnergy: (energyType: string = "auto", locale: string = "ka", tone?: string) => {
      const params = new URLSearchParams({ energy_type: energyType, locale });
      if (tone) params.append("tone", tone);
      return apiRequest<DailyEnergyResponse>(`/v1/interpretations/daily-energy?${params.toString()}`);
    },
    getWeeklyEnergy: (targetDate?: string, locale: string = "ka") => {
      const params = new URLSearchParams({ locale });
      if (targetDate) params.append("target_date", targetDate);
      return apiRequest<WeeklyEnergyResponse>(`/v1/interpretations/weekly-energy?${params.toString()}`);
    },
    unlockWeeklyEnergy: (targetDate?: string, timezone?: string) => {
      return apiRequest<WeeklyEnergyUnlockResponse>("/v1/interpretations/weekly-energy/unlock", {
        method: "POST",
        body: JSON.stringify({ target_date: targetDate, timezone }),
      });
    },
    getPersonalCatalog: (locale: string = "ka") =>
      apiRequest<PersonalCatalogResponse>(`/v1/interpretations/personal-catalog?locale=${locale}`),
    unlockPersonalLayer: (layerId: string) =>
      apiRequest<PersonalLayerUnlockResponse>("/v1/interpretations/personal-catalog/unlock", {
        method: "POST",
        body: JSON.stringify({ layer_id: layerId }),
      }),
    resolveNatal: (payload: NatalResolveRequest) =>
      apiRequest<NatalResolveResponseItem[]>("/v1/interpretations/resolve-natal", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    getDiscoveryPeople: (viewerId?: string) => {
      const params = viewerId ? `?viewer_id=${viewerId}` : "";
      return apiRequest<DiscoveryPerson[]>(`/v1/interpretations/discovery-people${params}`);
    },
    comparePreview: (payload: ComparePreviewRequest) =>
      apiRequest<ComparePreviewResponse>("/v1/interpretations/compare-preview", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          scoring_version: payload.scoring_version ?? "v2",
        }),
      }),
    getContract: (interpretationId: string, locale: string = "ka") =>
      apiRequest<Record<string, any>>(`/v1/interpretations/${interpretationId}?locale=${locale}`),
  },

  // Stars Economy & Wallet
  wallet: {
    getMe: () => apiRequest<WalletResponse>("/v1/wallet/me"),
    getTransactions: (limit: number = 20, offset: number = 0) =>
      apiRequest<TransactionsListResponse>(`/v1/wallet/transactions?limit=${limit}&offset=${offset}`),
    getEntitlements: () => apiRequest<EntitlementsListResponse>("/v1/wallet/entitlements"),
    getPricing: () => apiRequest<PricingConfigResponse>("/v1/wallet/pricing"),
    unlock: (itemType: string, itemKey: string) =>
      apiRequest<{ success: boolean; already_unlocked: boolean; item_type: string; item_key: string; stars_spent: number; balance_after: number; message: string }>("/v1/wallet/unlock", {
        method: "POST",
        body: JSON.stringify({ item_type: itemType, item_key: itemKey }),
      }),
  },

  // Content & Logic Inspector (Internal QA)
  inspector: {
    getData: (refresh: boolean = false) =>
      apiRequest<InspectorDataResponse>(`/v1/interpretations/inspector-data${refresh ? "?refresh=true" : ""}`),
  },

  // Geography & Canonical Locations
  geo: {
    searchCities: (q: string = "", limit: number = 10, signal?: AbortSignal) => {
      const params = new URLSearchParams({ q, limit: String(limit) });
      return apiRequest<CitySearchResponse>(`/v1/geo/cities/search?${params.toString()}`, {
        signal,
      });
    },
    getCity: (cityId: string) =>
      apiRequest<CanonicalCity>(`/v1/geo/cities/${cityId}`),
  },

  // JesterAI Privacy-Safe Gateway
  ai: {
    chat: (payload: AiChatRequest) =>
      apiRequest<AiChatResponse>("/v1/ai/chat", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    streamChat: async (
      payload: AiChatRequest,
      handlers: {
        onMeta?: (meta: { conversation_id: string }) => void;
        onDelta: (delta: string) => void;
        onDone: (res: AiChatResponse) => void;
        onError?: (err: { error?: string; message?: string }) => void;
      },
      signal?: AbortSignal
    ): Promise<void> => {
      const headers = new Headers({ "Content-Type": "application/json" });
      try {
        const authResult = await Promise.race([
          supabase.auth.getSession(),
          new Promise<{ data: { session: null } }>((resolve) =>
            setTimeout(() => resolve({ data: { session: null } }), 1500)
          ),
        ]);
        const token = authResult?.data?.session?.access_token;
        if (token) headers.set("Authorization", `Bearer ${token}`);
      } catch {
        // Ignore auth fallback
      }

      const response = await fetch(`${CONFIG.API_BASE_URL}/v1/ai/chat/stream`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal,
      });

      if (!response.ok) {
        let errorData: any = null;
        try {
          errorData = await response.json();
        } catch {
          errorData = { message: response.statusText };
        }
        const code = errorData?.error?.code || errorData?.error_code || errorData?.error || `HTTP_${response.status}`;
        const msg =
          errorData?.error?.message ||
          errorData?.message ||
          errorData?.detail ||
          response.statusText ||
          "Request failed";
        throw new ApiClientError(response.status, String(code), String(msg), errorData);
      }

      if (!response.body) {
        const fallback = await apiRequest<AiChatResponse>("/v1/ai/chat", {
          method: "POST",
          body: JSON.stringify(payload),
          signal,
        });
        if (fallback.conversation_id) handlers.onMeta?.({ conversation_id: fallback.conversation_id });
        handlers.onDelta(fallback.response);
        handlers.onDone(fallback);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let finished = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const clean = line.trim();
          if (!clean.startsWith("data:")) continue;
          const rawJson = clean.slice(5).trim();
          if (!rawJson) continue;
          let evt: any = null;
          try {
            evt = JSON.parse(rawJson);
          } catch {
            continue;
          }
          if (evt.type === "meta" && evt.conversation_id) {
            handlers.onMeta?.({ conversation_id: evt.conversation_id });
          } else if (evt.type === "delta" && evt.content) {
            handlers.onDelta(String(evt.content));
          } else if (evt.type === "done") {
            finished = true;
            handlers.onDone(evt as AiChatResponse);
          } else if (evt.type === "error") {
            finished = true;
            handlers.onError?.(evt);
            throw new ApiClientError(503, String(evt.error || "ai_stream_error"), String(evt.message || "JesterAI კავშირი შეწყდა."), evt);
          }
        }
      }

      if (!finished) {
        throw new ApiClientError(503, "ai_stream_incomplete", "პასუხის ნაკადი ნაადრევად შეწყდა.");
      }
    },
    getQuota: () => apiRequest<AiQuotaResponse>("/v1/ai/quota"),
    claimGift: () =>
      apiRequest<AiQuotaResponse>("/v1/ai/quota/claim-gift", {
        method: "POST",
      }),
    unlockPack: (idempotencyKey: string) =>
      apiRequest<AiQuotaResponse>("/v1/ai/quota/unlock-pack", {
        method: "POST",
        body: JSON.stringify({ idempotency_key: idempotencyKey }),
      }),
    getConversation: (conversationId: string) =>
      apiRequest<AiConversationHistoryResponse>(`/v1/ai/conversations/${conversationId}`),
  },

  // Support, Moderation & Account Deletion Requests (JST-010)
  support: {
    createReport: (payload: UserReportCreate) =>
      apiRequest<UserReportResponse>("/v1/support/reports", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    listMyReports: () =>
      apiRequest<UserReportResponse[]>("/v1/support/reports/me"),
    getDeletionRequest: () =>
      apiRequest<AccountDeletionStatusResponse>("/v1/support/account-deletion-request"),
    requestAccountDeletion: (reason?: string, hideProfile: boolean = true) =>
      apiRequest<AccountDeletionRequestResponse>("/v1/support/account-deletion-request", {
        method: "POST",
        body: JSON.stringify({ reason: reason || null, hide_profile: hideProfile }),
      }),
    cancelAccountDeletion: () =>
      apiRequest<AccountDeletionRequestResponse>("/v1/support/account-deletion-request/cancel", {
        method: "POST",
      }),
  },
};
