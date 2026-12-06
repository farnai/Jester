import React, { useState } from "react";
import { useParams, useNavigate, Link, Navigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { API } from "../../core/api/endpoints";
import { useAuth } from "../../core/auth/useAuth";
import { refreshSocial } from "../../core/realtime/SocialSync";
import {
  Card,
  Button,
  Badge,
  Avatar,
  Skeleton,
  ErrorState,
  PrivacySafeNotFoundState,
} from "../../shared/ui";
import { formatSignalTitleKa, formatStrengthKa } from "../../shared/utils/profileFormatting";
import { ConversationStarters } from "./components/ConversationStarters";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CATEGORY_MAP: Record<string, { label: string; icon: string }> = {
  harmony: { label: "ემოციური ჰარმონია", icon: "✨" },
  attraction: { label: "მიზიდულობა და ქიმია", icon: "🔥" },
  communication: { label: "ინტელექტუალური კავშირი", icon: "💬" },
  growth: { label: "პიროვნული ზრდა", icon: "🌱" },
  stability: { label: "სტაბილურობა და ნდობა", icon: "🏛️" },
  notice: { label: "ურთიერთობის დინამიკა", icon: "⚡" },
};

export const WhyPage: React.FC = () => {
  const { id, target_id } = useParams<{ id?: string; target_id?: string }>();
  const targetId = (id || target_id || "").trim();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);

  const isValidUUID = UUID_REGEX.test(targetId);

  if (!targetId || !isValidUUID) {
    return <Navigate to="/discover" replace />;
  }

  const { data: profile, error: profileError } = useQuery({
    queryKey: ["profile", targetId],
    queryFn: () => API.profiles.getProfileById(targetId),
    retry: false,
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
    queryKey: ["why-experience", targetId, relState],
    queryFn: async () => {
      const fetchPreview = async () => {
        const preview = await API.interpretations.comparePreview({
          target_user_id: targetId,
          locale: "ka",
        });
        return {
          score: preview.score,
          interpretation: preview.interpretation,
          connection_invitation: preview.connection_invitation,
          conversation_starter_details: preview.conversation_starter_details,
          data_quality: preview.data_quality,
          signals: preview.signals || [],
          best_topics: preview.best_topics || [],
          conversation_starters: preview.conversation_starters || [],
          deepAnalysis: preview.deep_analysis,
          raw: preview,
          isFullComparison: false,
        };
      };

      if (relState !== "accepted") {
        return fetchPreview();
      }

      try {
        const res = await API.compatibility.why(targetId);
        return {
          score: res.score,
          interpretation: res.interpretation,
          connection_invitation: res.connection_invitation,
          conversation_starter_details: res.conversation_starter_details,
          data_quality: res.data_quality,
          signals: res.signals || [],
          best_topics: res.best_topics || [],
          conversation_starters: res.conversation_starters || [],
          deepAnalysis: res.deep_analysis,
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

  const handleSendStarterToChat = async (starterText: string) => {
    setActionError(null);
    try {
      const conv = await API.conversations.createOrGetDirect(targetId);
      const url = starterText
        ? `/chat/${conv.id}?starter=${encodeURIComponent(starterText)}`
        : `/chat/${conv.id}`;
      navigate(url);
    } catch (err: any) {
      setActionError(
        err?.message || "პირადი ჩატის გასახსნელად საჭიროა დადასტურებული კავშირი."
      );
    }
  };

  if (relState === "blocked") {
    return <PrivacySafeNotFoundState message="პროფილი ან ურთიერთობის მონაცემები ვერ მოიძებნა." />;
  }

  if (profileError) {
    const err = profileError as any;
    if (err.statusCode === 404 || err.statusCode === 403) {
      return <PrivacySafeNotFoundState message="პროფილი ან ურთიერთობის მონაცემები ვერ მოიძებნა." />;
    }
  }

  if (isLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", maxWidth: "860px", margin: "0 auto" }}>
        <Skeleton width="180px" height="1.5rem" />
        <Card padded style={{ padding: "1.75rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Skeleton width="240px" height="1.75rem" />
          <Skeleton width="100%" height="4.5rem" />
        </Card>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
          <Skeleton height="140px" borderRadius="12px" />
          <Skeleton height="140px" borderRadius="12px" />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorState error={error as Error} onRetry={refetch} />;
  }

  if (!data) return null;

  const hasScore = data.score !== undefined && data.score !== null && !isNaN(data.score);
  const score = hasScore ? Math.round(data.score) : null;
  const primaryText =
    data.interpretation?.text ||
    data.deepAnalysis?.core_dynamic?.text ||
    data.deepAnalysis?.primary_interpretation?.text ||
    "თქვენს შორის ბუნებრივი ინტერესი და ცოცხალი დინამიკა იკვეთება.";

  const supportingSignals = (data.signals || [])
    .filter((s) => s.interpretation?.text || s.label)
    .slice(0, 4);

  const bestTopics = data.best_topics || [];
  const conversationStarters = data.conversation_starters || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem", maxWidth: "860px", margin: "0 auto", paddingBottom: "calc(3rem + env(safe-area-inset-bottom, 0px))" }}>
      {/* Breadcrumb Trail */}
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.45rem", fontSize: "0.875rem", fontWeight: 600 }}>
        <Link to="/discover" style={{ textDecoration: "none", color: "var(--jester-brand-orange-800)" }}>
          აღმოჩენა
        </Link>
        <span style={{ color: "var(--jester-border-interactive)" }}>/</span>
        <Link to={`/people/${targetId}`} style={{ textDecoration: "none", color: "var(--jester-brand-orange-800)" }}>
          {profile?.display_name || "პროფილი"}
        </Link>
        <span style={{ color: "var(--jester-border-interactive)" }}>/</span>
        <span style={{ color: "var(--jester-text-primary)" }}>რატომ ეს კავშირი?</span>
      </div>

      {/* Header & Person Identity Context */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          {profile && <Avatar src={profile.avatar_url} name={profile.display_name} size="md" />}
          <div>
            <h1 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, color: "var(--jester-text-primary)" }}>
              რატომ {profile?.display_name || "ეს ადამიანი"}?
            </h1>
            <div style={{ fontSize: "0.85rem", color: "var(--jester-text-secondary)", marginTop: "0.2rem" }}>
              ურთიერთობის დინამიკა და JESTER-ის შეფასება
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link to={`/people/${targetId}`} style={{ textDecoration: "none" }}>
            <Button variant="outline" size="sm">
              ← პროფილი
            </Button>
          </Link>
          <Link to={`/compare/${targetId}`} style={{ textDecoration: "none" }}>
            <Button variant="outline" size="sm">
              დეტალური შედარება ↗
            </Button>
          </Link>
        </div>
      </div>

      {/* Hero Insight */}
      <Card variant="accent" padded style={{ padding: "1.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
          <Badge variant="score" size="md">
            მთავარი ხედვა
          </Badge>

          {hasScore && score !== null && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.45rem",
                backgroundColor: "var(--jester-surface-card)",
                border: "1px solid var(--jester-accent-peach)",
                borderRadius: "20px",
                padding: "0.25rem 0.75rem",
              }}
            >
              <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--jester-brand-orange-800)" }}>
                თანხვედრა
              </span>
              <span style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--jester-brand-orange-800)" }}>
                {score}%
              </span>
            </div>
          )}
        </div>

        <p style={{ margin: 0, color: "var(--jester-text-primary)", fontSize: "1.05rem", lineHeight: 1.7, fontWeight: 500 }}>
          {primaryText}
        </p>
      </Card>

      {/* Connection Invitation */}
      <Card padded style={{ padding: "1.25rem 1.5rem", borderLeft: "4px solid var(--jester-brand-orange-500)" }}>
        <h3 style={{ margin: "0 0 0.45rem 0", fontSize: "1rem", fontWeight: 800, color: "var(--jester-brand-orange-900)" }}>
          ინსაითი ხდება მოწვევა
        </h3>
        <p style={{ margin: 0, color: "var(--jester-text-primary)", fontSize: "0.95rem", lineHeight: 1.65 }}>
          „{data.connection_invitation?.text || "ინსაითი მოგეწონა? გაუგზავნე კავშირის მოთხოვნა საუბრის დასაწყებად."}“
        </p>
      </Card>

      {/* Supporting Relationship Dynamics */}
      {supportingSignals.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "var(--jester-text-primary)" }}>
              რა ქმნის თქვენს დინამიკას
            </h2>
            <div style={{ fontSize: "0.86rem", color: "var(--jester-text-secondary)", marginTop: "0.2rem" }}>
              გამოკვეთილი საერთო წერტილები და კონტრასტები
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
            {supportingSignals.map((sig, i) => {
              const meta = CATEGORY_MAP[sig.category] || { label: "დინამიკა", icon: "✨" };
              const title = formatSignalTitleKa(sig.type, sig.label);
              const text = (sig.interpretation?.share_quote || sig.interpretation?.text || "").trim();
              const strengthKa = formatStrengthKa(sig.strength);

              return (
                <Card
                  key={`${sig.type}-${i}`}
                  padded
                  style={{
                    padding: "1.25rem",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.4rem", marginBottom: "0.45rem", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--jester-brand-orange-800)" }}>
                        {meta.icon} {meta.label}
                      </span>
                      {strengthKa && (
                        <span style={{ fontSize: "0.75rem", color: "var(--jester-text-secondary)", fontWeight: 600 }}>
                          {strengthKa}
                        </span>
                      )}
                    </div>

                    <h3 style={{ margin: "0 0 0.35rem 0", fontSize: "0.98rem", fontWeight: 700, color: "var(--jester-text-primary)" }}>
                      {title}
                    </h3>

                    {text && (
                      <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--jester-text-secondary)", lineHeight: 1.6 }}>
                        {text}
                      </p>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <Card variant="subtle" padded style={{ padding: "1.25rem 1.5rem" }}>
          <div style={{ color: "var(--jester-text-secondary)", fontSize: "0.9rem", lineHeight: 1.55 }}>
            დამატებითი დეტალები საჭიროებს დაბადების ზუსტ მონაცემებს. ძირითადი ხედვა და თემები მოცემულია ზემოთ.
          </div>
        </Card>
      )}

      <ConversationStarters
        bestTopics={bestTopics}
        conversationStarters={conversationStarters}
        isConnected={relState === "accepted"}
        onSendToChat={relState === "accepted" ? handleSendStarterToChat : undefined}
      />

      {/* Detailed Comparison Banner */}
      <Card
        padded
        style={{
          padding: "1.5rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
          backgroundColor: "var(--jester-color-insight-peach-bg)",
          border: "1px solid var(--jester-color-insight-peach-border)",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "var(--jester-text-primary)" }}>
            გინდა უფრო ღრმა გარჩევა?
          </h3>
          <p style={{ margin: "0.3rem 0 0 0", color: "var(--jester-text-secondary)", fontSize: "0.875rem", lineHeight: 1.5 }}>
            {relState === "accepted"
              ? "თქვენი კავშირი აქტიურია — ნახე სრული მრავალგანზომილებიანი შედარება."
              : "დეტალური განზომილებები და გარჩევა შეგიძლია გახსნა შედარების გვერდზე."}
          </p>
        </div>

        <Link to={`/compare/${targetId}`} style={{ textDecoration: "none" }}>
          <Button variant="brand" size="md">
            დეტალური შედარება →
          </Button>
        </Link>
      </Card>

      {/* Terminal Connection Action Card */}
      <Card padded style={{ padding: "1.25rem 1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.98rem", color: "var(--jester-text-primary)" }}>
              {relState === "accepted"
                ? "უკვე დაკავშირებული ხართ"
                : relState === "pending_out"
                  ? "კავშირის მოთხოვნა გაგზავნილია"
                  : relState === "pending_in"
                    ? `${profile?.display_name || "ამ ადამიანს"} შენთან დაკავშირება სურს`
                    : "ინსაითი მოგეწონა? დაიწყე საუბარი"}
            </div>
            <div style={{ fontSize: "0.85rem", color: "var(--jester-text-secondary)", marginTop: "0.2rem" }}>
              {relState === "accepted"
                ? "გადადი ჩატში ან გამოიყენე ზემოთ მოცემული სასაუბრო იდეა."
                : relState === "pending_out"
                  ? "მოთხოვნის დადასტურების შემდეგ გაიხსნება პირადი ჩატი."
                  : relState === "pending_in"
                    ? "მიიღე მოთხოვნა საუბრის გასახსნელად."
                    : "გაგზავნე მოთხოვნა, რომ ინსაითი რეალურ საუბრად იქცეს."}
            </div>
          </div>

          <div style={{ display: "flex", gap: "0.6rem" }}>
            {relState === "none" && (
              <Button
                variant="brand"
                size="md"
                isLoading={connectMutation.isPending}
                onClick={() => connectMutation.mutate()}
                style={{ minHeight: "44px", padding: "0 1.25rem" }}
              >
                დაკავშირება
              </Button>
            )}

            {relState === "pending_out" && (
              <Badge variant="warning" size="md" style={{ padding: "0.5rem 0.85rem" }}>
                მოლოდინშია
              </Badge>
            )}

            {relState === "pending_in" && (
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <Button
                  variant="brand"
                  size="md"
                  isLoading={transitionMutation.isPending}
                  onClick={() => transitionMutation.mutate("accept")}
                  style={{ minHeight: "44px" }}
                >
                  მოთხოვნის მიღება
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  isLoading={transitionMutation.isPending}
                  onClick={() => transitionMutation.mutate("decline")}
                  style={{ minHeight: "44px" }}
                >
                  უარყოფა
                </Button>
              </div>
            )}

            {relState === "accepted" && (
              <Button
                variant="brand"
                size="md"
                onClick={() => handleSendStarterToChat("")}
                style={{ minHeight: "44px", padding: "0 1.25rem" }}
              >
                ჩატის გახსნა
              </Button>
            )}
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            style={{
              marginTop: "0.85rem",
              padding: "0.75rem 1rem",
              borderRadius: "10px",
              backgroundColor: "var(--jester-color-status-danger-bg)",
              border: "1px solid var(--jester-color-status-danger-border)",
              color: "var(--jester-color-status-danger-text)",
              fontSize: "0.86rem",
              fontWeight: 600,
            }}
          >
            {actionError}
          </div>
        )}
      </Card>
    </div>
  );
};
