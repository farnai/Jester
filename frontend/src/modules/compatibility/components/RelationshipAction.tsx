import React from "react";
import { Card, Button, Badge } from "../../../shared/ui";

interface RelationshipActionProps {
  targetName: string;
  relState: "none" | "pending_out" | "pending_in" | "accepted" | "blocked";
  onConnect: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onOpenChat: () => void;
  isConnecting?: boolean;
  isTransitioning?: boolean;
  errorMessage?: string | null;
}

export const RelationshipAction: React.FC<RelationshipActionProps> = ({
  targetName,
  relState,
  onConnect,
  onAccept,
  onDecline,
  onOpenChat,
  isConnecting = false,
  isTransitioning = false,
  errorMessage = null,
}) => {
  if (relState === "blocked") {
    return null;
  }

  return (
    <Card
      padded
      style={{
        backgroundColor: "var(--jester-surface-card)",
        border: "1px solid var(--jester-border-soft)",
        borderRadius: "18px",
        padding: "1.5rem",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        boxShadow: "var(--jester-shadow-card-subtle)",
      }}
    >
      {/* State: none (Unconnected) */}
      {relState === "none" && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <div style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--jester-text-primary)" }}>
              დაუკავშირდი {targetName}-ს
            </div>
            <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.86rem", color: "var(--jester-text-secondary)" }}>
              გაუგზავნე კავშირის მოთხოვნა და გახსენი პირადი ჩატი.
            </p>
          </div>

          <Button
            variant="brand"
            size="md"
            isLoading={isConnecting}
            onClick={onConnect}
          >
            დაკავშირება
          </Button>
        </div>
      )}

      {/* State: pending_out (Request Sent) */}
      {relState === "pending_out" && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <div style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--jester-text-primary)" }}>
              მოთხოვნა გაგზავნილია
            </div>
            <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.86rem", color: "var(--jester-text-secondary)" }}>
              {targetName}-ის დადასტურების შემდეგ შეძლებთ მიმოწერას.
            </p>
          </div>

          <Badge variant="warning" size="md">
            მოლოდინშია
          </Badge>
        </div>
      )}

      {/* State: pending_in (Incoming Request) */}
      {relState === "pending_in" && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <div style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--jester-text-primary)" }}>
              {targetName}-ს შენთან დაკავშირება სურს
            </div>
            <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.86rem", color: "var(--jester-text-secondary)" }}>
              მიიღე მოთხოვნა პირადი საუბრის გასახსნელად.
            </p>
          </div>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Button
              variant="outline"
              size="md"
              isLoading={isTransitioning}
              onClick={onDecline}
            >
              უარყოფა
            </Button>
            <Button
              variant="brand"
              size="md"
              isLoading={isTransitioning}
              onClick={onAccept}
            >
              მოთხოვნის მიღება
            </Button>
          </div>
        </div>
      )}

      {/* State: accepted (Connected) */}
      {relState === "accepted" && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <div>
            <div style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--jester-text-primary)" }}>
              უკვე დაკავშირებული ხართ
            </div>
            <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.86rem", color: "var(--jester-text-secondary)" }}>
              გახსენი ჩატი და განაგრძე საუბარი პირადად.
            </p>
          </div>

          <Button
            variant="brand"
            size="md"
            onClick={onOpenChat}
          >
            ჩატის გახსნა
          </Button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          style={{
            padding: "0.75rem 1rem",
            borderRadius: "10px",
            backgroundColor: "var(--jester-color-status-danger-bg)",
            border: "1px solid var(--jester-color-status-danger-border)",
            color: "var(--jester-color-status-danger-text)",
            fontSize: "0.86rem",
            fontWeight: 600,
          }}
        >
          {errorMessage}
        </div>
      )}
    </Card>
  );
};
