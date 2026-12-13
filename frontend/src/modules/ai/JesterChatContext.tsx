import React, { createContext, useCallback, useContext, useState } from 'react';
import type { AiDailyContextInput, AiSurfaceContextInput } from '../../core/api/types';

export interface OpenJesterOptions {
  dailyContext?: AiDailyContextInput | null;
  surfaceContext?: AiSurfaceContextInput | null;
}

interface JesterChatContextValue {
  isOpen: boolean;
  activeTab: 'jester' | 'list';
  dailyContext: AiDailyContextInput | null;
  surfaceContext: AiSurfaceContextInput | null;
  openJester: (options?: OpenJesterOptions) => void;
  openInboxDock: () => void;
  setActiveTab: (tab: 'jester' | 'list') => void;
  minimizeDock: () => void;
  clearLaunchContext: () => void;
}

const JesterChatContext = createContext<JesterChatContextValue>({
  isOpen: false,
  activeTab: 'jester',
  dailyContext: null,
  surfaceContext: null,
  openJester: () => {},
  openInboxDock: () => {},
  setActiveTab: () => {},
  minimizeDock: () => {},
  clearLaunchContext: () => {},
});

export const JesterChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'jester' | 'list'>('jester');
  const [dailyContext, setDailyContext] = useState<AiDailyContextInput | null>(null);
  const [surfaceContext, setSurfaceContext] = useState<AiSurfaceContextInput | null>(null);

  const openJester = useCallback((options?: OpenJesterOptions) => {
    if (options && 'dailyContext' in options) {
      setDailyContext(options.dailyContext ?? null);
    }
    if (options && 'surfaceContext' in options) {
      setSurfaceContext(options.surfaceContext ?? null);
    }
    setActiveTab('jester');
    setIsOpen(true);
  }, []);

  const openInboxDock = useCallback(() => {
    setActiveTab('list');
    setIsOpen(true);
  }, []);

  const minimizeDock = useCallback(() => {
    setIsOpen(false);
  }, []);

  const clearLaunchContext = useCallback(() => {
    setDailyContext(null);
    setSurfaceContext(null);
  }, []);

  return (
    <JesterChatContext.Provider
      value={{
        isOpen,
        activeTab,
        dailyContext,
        surfaceContext,
        openJester,
        openInboxDock,
        setActiveTab,
        minimizeDock,
        clearLaunchContext,
      }}
    >
      {children}
    </JesterChatContext.Provider>
  );
};

export function useJesterChat(): JesterChatContextValue {
  return useContext(JesterChatContext);
}
