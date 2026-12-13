import React, { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../core/auth/useAuth";
import { API } from "../core/api/endpoints";
import { supabase } from "../core/realtime/supabase";
import { DebugBar } from "./DebugBar";
import { SocialSync } from '../core/realtime/SocialSync';
import { HomeNavigation, HomeMobileNavigation } from "../modules/home/HomeNavigation";
import { JesterChatProvider } from "../modules/ai/JesterChatContext";
import { JesterChatDock } from "../modules/ai/JesterChatDock";

export const AppShell: React.FC = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: API.profiles.getMyProfile,
    enabled: !!user,
    staleTime: 60_000,
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: API.notifications.list,
    enabled: !!user,
    staleTime: 30_000,
  });

  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.read_at).length;

  useEffect(() => {
    if (!user) return;

    // Subscribe to realtime notifications and keep the shared React Query cache synchronized
    const channel = supabase
      .channel(`public:notifications:user_id=eq.${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth/login");
  };

  return (
    <JesterChatProvider>
      <div className="app-container home-shell">
        <SocialSync />
        {/* Global Desktop Header */}
        <HomeNavigation
          unreadCount={unreadCount}
          signOut={handleSignOut}
          profileName={profile.data?.display_name}
          avatarUrl={profile.data?.avatar_url}
          userEmail={user?.email}
        />

        {/* Main Responsive Viewport */}
        <main className="app-main-viewport home-main-viewport">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <HomeMobileNavigation />

        {/* Global Floating JESTER + Inbox Chat Dock */}
        <JesterChatDock />

        {/* Development-Only Debug Bar */}
        <DebugBar />
      </div>
    </JesterChatProvider>
  );
};
