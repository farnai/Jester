import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import { trackEvent } from '../../core/analytics/analytics';
import { Button, Card } from '../../shared/ui';

export const AccountSafetyCard: React.FC = () => {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [hideProfile, setHideProfile] = useState(true);

  const deletionQuery = useQuery({
    queryKey: ['account-deletion-request'],
    queryFn: API.support.getDeletionRequest,
    retry: false,
  });

  const reportsQuery = useQuery({
    queryKey: ['my-support-reports'],
    queryFn: API.support.listMyReports,
    retry: false,
  });

  const requestDeletionMutation = useMutation({
    mutationFn: () => API.support.requestAccountDeletion(reason, hideProfile),
    onSuccess: () => {
      trackEvent('account_deletion_requested', { hide_profile: hideProfile });
      setConfirmOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['account-deletion-request'] });
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
    },
  });

  const cancelDeletionMutation = useMutation({
    mutationFn: API.support.cancelAccountDeletion,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['account-deletion-request'] });
    },
  });

  const hasPending = Boolean(deletionQuery.data?.has_pending_request);
  const activeReq = deletionQuery.data?.request;
  const reportsCount = reportsQuery.data?.length ?? 0;

  return (
    <Card padded style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div>
        <h3
          style={{
            margin: '0 0 0.25rem 0',
            fontSize: '1.05rem',
            color: 'var(--jester-color-account-heading, #0f172a)',
          }}
        >
          უსაფრთხოება, მხარდაჭერა და ანგარიშის წაშლის მოთხოვნა
        </h3>
        <p
          style={{
            margin: 0,
            color: 'var(--jester-color-account-muted, #64748b)',
            fontSize: '0.85rem',
            lineHeight: 1.45,
          }}
        >
          მომხმარებლის უსაფრთხოების დაცვა და ანგარიშის წაშლის არადესტრუქციული მოთხოვნა.
          დახმარებისთვის: support@jester.ge · გაგზავნილი საჩივრები: <strong>{reportsCount}</strong>
        </p>
      </div>

      {hasPending && activeReq ? (
        <div
          role="status"
          style={{
            padding: '0.9rem 1rem',
            borderRadius: '10px',
            backgroundColor: 'var(--jester-primitive-warning-soft, #FFF3DE)',
            border: '1px solid var(--jester-primitive-warning-border, #FFE0B2)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--jester-primitive-warning-base, #925C18)' }}>
            ანგარიშის წაშლის მოთხოვნა მოლოდინის რეჟიმშია (Pending)
          </div>
          <div style={{ fontSize: '0.83rem', color: 'var(--jester-primitive-orange-900, #713111)', lineHeight: 1.45 }}>
            შენი მოთხოვნა დაფიქსირებულია მხარდაჭერის გუნდთან დასამუშავებლად (
            {new Date(activeReq.requested_at).toLocaleDateString('ka-GE')}). მანამდე შეგიძლია
            მოთხოვნა ნებისმიერ დროს გააუქმო.
          </div>
          <div>
            <Button
              variant="secondary"
              size="sm"
              isLoading={cancelDeletionMutation.isPending}
              onClick={() => cancelDeletionMutation.mutate()}
            >
              მოთხოვნის გაუქმება
            </Button>
          </div>
        </div>
      ) : confirmOpen ? (
        <div
          style={{
            padding: '0.9rem 1rem',
            borderRadius: '10px',
            backgroundColor: 'var(--jester-color-account-card-bg, #f8fafc)',
            border: '1px solid var(--jester-color-account-border, #e2e8f0)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.85rem', lineHeight: 1.45 }}>
            ანგარიშის წაშლის მოთხოვნა იგზავნება გადამოწმებისთვის და მონაცემები მყისიერად არ იშლება.
            სურვილის შემთხვევაში შეგიძლია პროფილი დაუყოვნებლივ დამალო აღმოჩენის სიიდან.
          </p>
          <textarea
            rows={2}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="მიზეზი (არასავალდებულო)…"
            style={{
              width: '100%',
              padding: '0.55rem',
              borderRadius: '8px',
              border: '1px solid var(--jester-primitive-paper-border-muted, #D8D1C7)',
              fontFamily: 'inherit',
              fontSize: '0.88rem',
              boxSizing: 'border-box',
            }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem' }}>
            <input
              type="checkbox"
              checked={hideProfile}
              onChange={(e) => setHideProfile(e.target.checked)}
            />
            <span>დამალე ჩემი პროფილი აღმოჩენის სიიდან მოთხოვნის დამუშავებამდე</span>
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              size="sm"
              isLoading={requestDeletionMutation.isPending}
              onClick={() => requestDeletionMutation.mutate()}
            >
              დაადასტურე წაშლის მოთხოვნა
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmOpen(false)}
            >
              გაუქმება
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmOpen(true)}
          >
            ანგარიშის წაშლის მოთხოვნა
          </Button>
        </div>
      )}

      {(requestDeletionMutation.isError || cancelDeletionMutation.isError) && (
        <p role="alert" style={{ margin: 0, color: 'var(--jester-primitive-danger-base, #AE3534)', fontSize: '0.85rem' }}>
          მოთხოვნის შესრულება ვერ მოხერხდა. სცადეთ ხელახლა.
        </p>
      )}
    </Card>
  );
};
