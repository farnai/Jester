import React, { useState } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { API } from "../../core/api/endpoints";
import { useAuth } from "../../core/auth/useAuth";
import { refreshSocial } from "../../core/realtime/SocialSync";
import { ProfileResponse, Signal } from "../../core/api/types";
import {
  Skeleton,
  ErrorState,
  PrivacySafeNotFoundState,
} from "../../shared/ui";
import { RelationshipHeader } from "./components/RelationshipHeader";
import { RelationshipHighlights } from "./components/RelationshipHighlights";
import { DimensionCards } from "./components/DimensionCards";
import { ContextLensesSection } from "./components/ContextLensesSection";
import { DeepAnalysisSection } from "./components/DeepAnalysisSection";
import { ConversationStarters } from "./components/ConversationStarters";
import { RelationshipAction } from "./components/RelationshipAction";
import { useJesterChat } from "../ai/JesterChatContext";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ComparePage: React.FC = () => {
  const { id, target_id } = useParams<{ id?: string; target_id?: string }>();
  const targetId = (id || target_id || "").trim();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { openJester } = useJesterChat();
  const [actionError, setActionError] = useState<string | null>(null);
  const [scoringVersion, setScoringVersion] = useState<"v2" | "v1">("v2");

  const isValidUUID = UUID_REGEX.test(targetId);

  if (!targetId || !isValidUUID) {
    return <Navigate to="/discover" replace />;
  }

  const { data: targetProfile, error: targetProfileError } = useQuery({
    queryKey: ["profile", targetId],
    queryFn: () => API.profiles.getProfileById(targetId),
    retry: false,
  });

  const { data: viewerProfile } = useQuery<ProfileResponse>({
    queryKey: ["profile", "me"],
    queryFn: API.profiles.getMyProfile,
    enabled: !!user,
  });

  const connectionsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: API.connections.list,
  });
  const connections = connectionsQuery.data;

  const myConnection = connections?.find(
    (c) =>
      (c.user_a_id === user?.id && c.user_b_id === targetId) ||
      (c.user_b_id === user?.id && c.user_a_id === targetId)
  );

  let relState: "none" | "pending_out" | "pending_in" | "accepted" | "blocked" = "none";
  if (myConnection) {
    if (myConnection.status === "pending") {
      relState = myConnection.initiated_by === user?.id ? "pending_out" : "pending_in";
    } else if (myConnection.status === "accepted") {
      relState = "accepted";
    } else if (myConnection.status === "blocked") {
      relState = "blocked";
    }
  }

  const connectionsSettled = !connectionsQuery.isPending || connectionsQuery.isError;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["compatibility-us", targetId, relState, scoringVersion],
    queryFn: async () => {
      const fetchPreview = async () => {
        const preview = await API.interpretations.comparePreview({
          target_user_id: targetId,
          locale: "ka",
          scoring_version: scoringVersion,
        });
        return {
          score: preview.score,
          dimensions: preview.dimensions,
          friction_index: preview.friction_index ?? null,
          balance_label: preview.balance_label ?? null,
          context_lenses: preview.context_lenses ?? [],
          interpretation: preview.interpretation,
          connection_invitation: preview.connection_invitation,
          signals: (preview.signals || []) as unknown as Signal[],
          best_topics: preview.best_topics || [],
          conversation_starters: preview.conversation_starters || [],
          conversation_starter_details: preview.conversation_starter_details,
          data_quality: preview.data_quality,
          deep_analysis: preview.deep_analysis,
          engine_version: preview.engine_version,
          raw: preview,
          isFullComparison: false,
        };
      };

      if (relState !== "accepted") {
        return fetchPreview();
      }

      try {
        const res = await API.compatibility.compare(targetId, scoringVersion);
        return {
          score: res.score,
          dimensions: res.dimensions,
          friction_index: res.friction_index ?? null,
          balance_label: res.balance_label ?? null,
          context_lenses: res.context_lenses ?? [],
          interpretation: res.interpretation,
          connection_invitation: res.connection_invitation,
          signals: (res.signals || []) as unknown as Signal[],
          best_topics: res.best_topics || [],
          conversation_starters: res.conversation_starters || [],
          conversation_starter_details: res.conversation_starter_details,
          data_quality: res.data_quality,
          deep_analysis: res.deep_analysis,
          engine_version: res.engine_version,
          raw: res,
          isFullComparison: true,
        };
      } catch (err: any) {
        if (err.statusCode === 403 || err.status === 403) {
          return fetchPreview();
        }
        throw err;
      }
    },
    enabled: !!targetId && connectionsSettled && relState !== "blocked",
    retry: false,
  });

  const invalidateConnectionCaches = () => {
    setActionError(null);
    refreshSocial(queryClient);
    queryClient.invalidateQueries({ queryKey: ["connections"] });
    queryClient.invalidateQueries({ queryKey: ["discovery-deck"] });
    queryClient.invalidateQueries({ queryKey: ["compatibility-us", targetId] });
    queryClient.invalidateQueries({ queryKey: ["why-experience", targetId] });
  };

  const connectMutation = useMutation({
    mutationFn: () => API.connections.create(targetId),
    onSuccess: invalidateConnectionCaches,
    onError: (err: Error) => {
      setActionError(err.message || "კავშირის მოთხოვნა ვერ გაიგზავნა.");
    },
  });

  const transitionMutation = useMutation({
    mutationFn: (action: "accept" | "decline" | "block" | "remove") => {
      if (!myConnection) throw new Error("კავშირი მიუწვდომელია.");
      return API.connections.transition(myConnection.id, action);
    },
    onSuccess: invalidateConnectionCaches,
    onError: (err: Error) => {
      setActionError(err.message || "მოქმედება ვერ შესრულდა. სცადე ხელახლა.");
    },
  });

  const handleOpenChat = async () => {
    setActionError(null);
    try {
      const conv = await API.conversations.createOrGetDirect(targetId);
      navigate(`/chat/${conv.id}`);
    } catch (err: any) {
      setActionError(
        err?.message || "პირადი ჩატის გასახსნელად საჭიროა დადასტურებული კავშირი."
      );
    }
  };

  const handleSendStarterToChat = async (starterText: string) => {
    setActionError(null);
    try {
      const conv = await API.conversations.createOrGetDirect(targetId);
      navigate(`/chat/${conv.id}?starter=${encodeURIComponent(starterText)}`);
    } catch (err: any) {
      setActionError(
        err?.message || "პირადი ჩატის გასახსნელად საჭიროა დადასტურებული კავშირი."
      );
    }
  };

  if (relState === "blocked") {
    return <PrivacySafeNotFoundState message="პროფილი ან ურთიერთობის მონაცემები ვერ მოიძებნა." />;
  }

  if (targetProfileError) {
    const err = targetProfileError as any;
    if (err.statusCode === 404 || err.statusCode === 403) {
      return <PrivacySafeNotFoundState message="პროფილი ან ურთიერთობის მონაცემები ვერ მოიძებნა." />;
    }
  }

  if (error) {
    const err = error as any;
    if (err.statusCode === 404) {
      return <PrivacySafeNotFoundState message="პროფილი ან ურთიერთობის მონაცემები ვერ მოიძებნა." />;
    }
    return <ErrorState error={error as Error} onRetry={refetch} />;
  }

  if (isLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", maxWidth: "860px", margin: "0 auto" }}>
        <div
          style={{
            backgroundColor: "var(--jester-surface-card)",
            border: "1px solid var(--jester-border-soft)",
            borderRadius: "18px",
            padding: "1.5rem",
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Skeleton width="120px" height="1.2rem" />
            <Skeleton width="90px" height="1.5rem" borderRadius="9999px" />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <Skeleton width="56px" height="56px" circle />
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              <Skeleton width="160px" height="0.9rem" />
              <Skeleton width="240px" height="1.4rem" />
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <Skeleton width="200px" height="1.2rem" />
          <Skeleton width="100%" height="80px" borderRadius="12px" />
          <Skeleton width="100%" height="70px" borderRadius="12px" />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <Skeleton width="220px" height="1.2rem" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.85rem" }}>
            <Skeleton width="100%" height="90px" borderRadius="12px" />
            <Skeleton width="100%" height="90px" borderRadius="12px" />
            <Skeleton width="100%" height="90px" borderRadius="12px" />
            <Skeleton width="100%" height="90px" borderRadius="12px" />
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const targetName = targetProfile?.display_name || "მომხმარებელი";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1.75rem",
        maxWidth: "860px",
        margin: "0 auto",
        paddingBottom: "calc(3rem + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.75rem",
        }}
      >
        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--jester-text-secondary)" }}>
          ანალიზის მოდელი: {data.engine_version || scoringVersion.toUpperCase()}
        </span>
        <div
          role="group"
          aria-label="თავსებადობის მოდელის შედარება"
          style={{
            display: "inline-flex",
            padding: "0.2rem",
            borderRadius: "9999px",
            border: "1px solid var(--jester-border-soft)",
            backgroundColor: "var(--jester-surface-card)",
            gap: "0.2rem",
          }}
        >
          {(["v2", "v1"] as const).map((ver) => {
            const active = scoringVersion === ver;
            return (
              <button
                key={ver}
                type="button"
                onClick={() => setScoringVersion(ver)}
                style={{
                  border: "none",
                  borderRadius: "9999px",
                  padding: "0.35rem 0.8rem",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  backgroundColor: active ? "var(--jester-brand-orange-500)" : "transparent",
                  color: active ? "var(--jester-surface-card)" : "var(--jester-text-secondary)",
                }}
              >
                {ver === "v2" ? "V2 ბეტა" : "V1 კლასიკური"}
              </button>
            );
          })}
        </div>
      </div>

      <RelationshipHeader
        targetProfile={targetProfile}
        viewerProfile={viewerProfile}
        score={data.score}
        dataQuality={data.data_quality}
        interpretation={data.interpretation}
      />

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={() =>
            openJester({
              surfaceContext: {
                surface: "compare",
                target_user_id: targetId,
                title: data.balance_label || "თავსებადობა",
                summary:
                  (data.interpretation?.share_quote || data.interpretation?.hook || "").slice(0, 350) || undefined,
                target_name: targetName,
              },
            })
          }
          style={{
            border: "1px solid var(--jester-home-gold-hairline)",
            backgroundColor: "var(--jester-home-surface-soft)",
            color: "var(--jester-home-ink)",
            borderRadius: "9999px",
            padding: "0.6rem 1.15rem",
            fontSize: "0.86rem",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          ჰკითხე ჯესტერს ჩვენზე →
        </button>
      </div>

      <RelationshipHighlights
        interpretation={data.interpretation}
        signals={data.signals}
      />

      <DimensionCards
        dimensions={data.dimensions}
        frictionIndex={data.friction_index}
        balanceLabel={data.balance_label}
      />

      <ContextLensesSection lenses={data.context_lenses} />

      <DeepAnalysisSection deepAnalysis={data.deep_analysis} />

      <ConversationStarters
        bestTopics={data.best_topics}
        conversationStarters={data.conversation_starters}
        isConnected={relState === "accepted"}
        onSendToChat={handleSendStarterToChat}
      />

      <RelationshipAction
        targetName={targetName}
        relState={relState}
        onConnect={() => connectMutation.mutate()}
        onAccept={() => transitionMutation.mutate("accept")}
        onDecline={() => transitionMutation.mutate("decline")}
        onOpenChat={handleOpenChat}
        isConnecting={connectMutation.isPending}
        isTransitioning={transitionMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  );
};
