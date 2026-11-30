import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { trackEvent } from '../../core/analytics/analytics';
import type { ReportReasonCategory, ReportTargetType } from '../../core/api/types';

interface ReportUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportedUserId?: string | null;
  targetType?: ReportTargetType;
  targetId?: string | null;
  targetLabel?: string;
}

const REASON_OPTIONS: Array<{ value: ReportReasonCategory; label: string }> = [
  { value: 'harassment', label: 'შევიწროება / უხეში ქცევა' },
  { value: 'spam', label: 'სპამი ან თაღლითობა' },
  { value: 'impersonation', label: 'ყალბი პროფილი / სხვისი სახელით მოქმედება' },
  { value: 'inappropriate_content', label: 'შეუფერებელი კონტენტი' },
  { value: 'underage_concern', label: '18+ ასაკობრივი ეჭვი' },
  { value: 'other', label: 'სხვა' },
];

export const ReportUserModal: React.FC<ReportUserModalProps> = ({
  isOpen,
  onClose,
  reportedUserId,
  targetType = 'profile',
  targetId,
  targetLabel,
}) => {
  const queryClient = useQueryClient();
  const [reasonCategory, setReasonCategory] = useState<ReportReasonCategory>('harassment');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const reportMutation = useMutation({
    mutationFn: () =>
      API.support.createReport({
        reported_user_id: reportedUserId || null,
        target_type: targetType,
        target_id: targetId || reportedUserId || null,
        reason_category: reasonCategory,
        details: details.trim() || null,
        also_block: Boolean(reportedUserId && alsoBlock),
      }),
    onSuccess: (res) => {
      trackEvent('support_report_submitted', {
        target_type: targetType,
        reason_category: reasonCategory,
        blocked: Boolean(res.blocked_target),
      });
      setSubmitted(true);
      void queryClient.invalidateQueries({ queryKey: ['my-support-reports'] });
      if (res.blocked_target) {
        void queryClient.invalidateQueries({ queryKey: ['connections'] });
        void queryClient.invalidateQueries({ queryKey: ['discovery-newest'] });
        void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }
    },
  });

  if (!isOpen) return null;

  const handleClose = () => {
    setSubmitted(false);
    setDetails('');
    reportMutation.reset();
    onClose();
  };

  return (
    <div className="home-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
      <div className="home-modal-backdrop" onClick={handleClose} />
      <div className="home-modal-card" style={{ maxWidth: '520px', width: '92%' }} lang="ka">
        <div className="home-modal-header">
          <div>
            <h3 id="report-modal-title" className="home-modal-title">
              საჩივრის გაგზავნა
            </h3>
            <p className="home-modal-subtitle">
              {targetLabel
                ? `${targetLabel} — მოდერაციისა და უსაფრთხოების გუნდისთვის`
                : 'მოდერაციისა და უსაფრთხოების გუნდისთვის'}
            </p>
          </div>
          <button
            type="button"
            className="home-modal-close-btn"
            onClick={handleClose}
            aria-label="დახურვა"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '8px' }}>
            <div
              role="status"
              style={{
                padding: '14px',
                borderRadius: '14px',
                background: 'var(--jester-primitive-success-soft, #EAF4EA)',
                border: '1px solid var(--jester-primitive-success-border, #BACAAC)',
                color: 'var(--jester-primitive-success-base, #4B6242)',
                fontSize: '0.92rem',
              }}
            >
              საჩივარი მიღებულია.
              {alsoBlock && reportedUserId
                ? ' ეს მომხმარებელი დაიბლოკა და შენს სივრცეში ვეღარ გამოჩნდება.'
                : ' ჩვენი გუნდი განიხილავს შენს მოთხოვნას.'}
            </div>
            <div className="home-modal-actions">
              <button type="button" className="home-btn home-btn-primary" onClick={handleClose}>
                დახურვა
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reportMutation.mutate();
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '8px' }}
          >
            <div>
              <label
                htmlFor="report-reason-select"
                style={{ display: 'block', fontWeight: 600, fontSize: '0.88rem', marginBottom: '6px' }}
              >
                მიზეზი
              </label>
              <select
                id="report-reason-select"
                value={reasonCategory}
                onChange={(e) => setReasonCategory(e.target.value as ReportReasonCategory)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--home-card-border, #d8d0c5)',
                  background: 'var(--jester-primitive-paper-card, #FFFFFF)',
                  fontSize: '0.92rem',
                }}
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-details-input"
                style={{ display: 'block', fontWeight: 600, fontSize: '0.88rem', marginBottom: '6px' }}
              >
                დამატებითი დეტალები (არასავალდებულო)
              </label>
              <textarea
                id="report-details-input"
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="მოკლედ აღწერე სიტუაცია…"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--home-card-border, #d8d0c5)',
                  fontFamily: 'inherit',
                  fontSize: '0.92rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {reportedUserId && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                />
                <span>ასევე დაბლოკე ეს მომხმარებელი და დამალე ჩემი სიიდან</span>
              </label>
            )}

            {reportMutation.isError && (
              <p role="alert" style={{ margin: 0, color: 'var(--jester-primitive-danger-base, #AE3534)', fontSize: '0.88rem' }}>
                {reportMutation.error instanceof Error
                  ? reportMutation.error.message
                  : 'საჩივრის გაგზავნა ვერ მოხერხდა.'}
              </p>
            )}

            <div className="home-modal-actions">
              <button
                type="submit"
                className="home-btn home-btn-primary"
                disabled={reportMutation.isPending}
              >
                {reportMutation.isPending ? 'იგზავნება…' : 'საჩივრის გაგზავნა'}
              </button>
              <button type="button" className="home-btn home-btn-ghost" onClick={handleClose}>
                გაუქმება
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
