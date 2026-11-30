import React from 'react';
import { Link } from 'react-router-dom';
import { JesterAiChatPanel } from './JesterAiChatPanel';
import './jester-ai.css';

export const JesterAiPage: React.FC = () => {
  return (
    <div className="jester-ai-page-shell" lang="ka">
      <div style={{ marginBottom: '12px' }}>
        <Link to="/" className="person-back-link">
          ← მთავარზე დაბრუნება
        </Link>
      </div>
      <div className="jester-ai-page-card">
        <JesterAiChatPanel title="JESTER · პირადი დიალოგი" />
      </div>
    </div>
  );
};
