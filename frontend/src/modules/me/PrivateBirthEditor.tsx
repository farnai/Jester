import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API } from '../../core/api/endpoints';
import type { BirthDataPayload } from '../../core/api/types';
import { useAuth } from '../../core/auth/useAuth';
import { BirthDateInput, Button, CitySelector, LoadingState } from '../../shared/ui';
import './me.css';

export function PrivateBirthEditor() {
  const { user } = useAuth();
  const initial = useQuery({
    queryKey: ['birth-data', user?.id],
    queryFn: () => API.astrology.getBirthData(user!.id),
    enabled: !!user,
    retry: false,
  });
  if (!user || initial.isPending) return <LoadingState message="პირადი მონაცემები იტვირთება…" />;
  if (initial.isError) return <div role="alert"><p>პირადი მონაცემები ვერ ჩაიტვირთა.</p><Button onClick={() => void initial.refetch()}>ხელახლა ცდა</Button></div>;
  return <PrivateFields key={user.id} initial={initial.data ?? null} />;
}

function PrivateFields({ initial }: { initial: BirthDataPayload | null }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [date, setDate] = useState(initial?.birth_date ?? '');
  const [time, setTime] = useState(initial?.birth_time?.slice(0, 5) ?? '');
  const [precision, setPrecision] = useState<BirthDataPayload['birth_time_precision']>(initial?.birth_time_precision ?? 'unknown');
  const [cityId, setCityId] = useState<string | null>(initial?.birth_city_id ?? null);
  const [cityLabel, setCityLabel] = useState(initial?.place_label ?? '');
  const hasLegacyPlace = Boolean(initial?.place_label && initial.latitude != null && initial.longitude != null && initial.birth_timezone && cityLabel === initial.place_label);
  const canSave = Boolean(date && (cityId || hasLegacyPlace) && (precision === 'unknown' || time));
  const save = useMutation({
    mutationFn: async () => {
      const city = cityId ? await API.geo.getCity(cityId) : null;
      return API.astrology.saveOwnBirthData({
        birth_date: date,
        birth_time: precision === 'unknown' ? null : `${time}:00`,
        birth_time_precision: precision,
        birth_timezone: city?.timezone ?? initial?.birth_timezone,
        latitude: city?.latitude ?? initial?.latitude,
        longitude: city?.longitude ?? initial?.longitude,
        place_label: cityLabel,
        birth_city_id: cityId,
      });
    },
    onSuccess: async () => {
      await Promise.all(['birth-data', 'astrology', 'personal-catalog', 'daily-energy', 'natal-observations', 'compare-preview'].map((key) => cache.invalidateQueries({ queryKey: [key] })));
      navigate('/me', { replace: true });
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSave && !save.isPending) save.mutate();
  };

  return (
    <section className="me-page me-private-editor" data-clarity-mask="true">
      <Link className="me-private-back" to="/me">← ჩემს პროფილზე დაბრუნება</Link>
      <header className="me-section-head">
        <span className="social-surface-kicker">მხოლოდ შენთვის</span>
        <h1>დაბადების მონაცემები</h1>
        <p>თარიღი, დრო და ადგილი საჯარო პროფილში არ ჩანს. ცვლილების შენახვისას შენი პირადი ანალიზი ხელახლა გამოითვლება.</p>
      </header>
      <form className="me-settings-card me-settings-form" onSubmit={submit}>
        <BirthDateInput value={date} onChange={setDate} label="დაბადების თარიღი" disabled={save.isPending} />
        <label className="me-field-group">დროის სიზუსტე
          <select className="me-textarea" value={precision} onChange={(event) => setPrecision(event.target.value as BirthDataPayload['birth_time_precision'])}>
            <option value="unknown">არ ვიცი</option><option value="approximate">დაახლოებით ვიცი</option><option value="exact">ზუსტად ვიცი</option>
          </select>
        </label>
        {precision !== 'unknown' && <label className="me-field-group">დაბადების დრო<input type="time" className="me-textarea" value={time} onChange={(event) => setTime(event.target.value)} required /></label>}
        {hasLegacyPlace && !cityId && <p className="me-footer-meta">შენახული ადგილი: {cityLabel}</p>}
        <CitySelector value={cityId} initialDisplayLabel={cityLabel} label="დაბადების ქალაქი"
          disabled={save.isPending}
          onChange={(city) => { setCityId(city.city_id); setCityLabel(city.display_name); }}
          onClear={() => { setCityId(null); setCityLabel(''); }} />
        {save.isError && <p className="me-inline-notice is-error" role="alert">მონაცემები ვერ შეინახა. გადაამოწმე ველები და სცადე ხელახლა.</p>}
        <div><Button variant="brand" type="submit" disabled={!canSave} isLoading={save.isPending}>შენახვა და გადათვლა</Button></div>
      </form>
    </section>
  );
}
