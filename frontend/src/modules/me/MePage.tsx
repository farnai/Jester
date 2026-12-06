import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { API } from "../../core/api/endpoints";
import { useAuth } from "../../core/auth/useAuth";
import {
  ProfileResponse,
  ProfileUpdate,
  SafeDerivedAstrologyResponse,
  NatalResolveResponseItem,
} from "../../core/api/types";
import { Button, Input, Badge, Skeleton, LoadingState, ErrorState, CitySelector } from "../../shared/ui";
import { formatElementKa, formatModalityKa, formatZodiacSign } from "../../shared/utils/profileFormatting";
import { SocialIdentity } from "../people/SocialIdentity";
import { AccountSafetyCard } from "../support/AccountSafetyCard";
import "./me.css";

export const MePage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<"insights" | "settings">("insights");
  const [recalcNotice, setRecalcNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const {
    data: profile,
    isLoading: loadingProfile,
    error: errorProfile,
  } = useQuery<ProfileResponse>({
    queryKey: ["profile", "me"],
    queryFn: API.profiles.getMyProfile,
  });

  const {
    data: astro,
    isLoading: loadingAstro,
    error: errorAstro,
  } = useQuery<SafeDerivedAstrologyResponse>({
    queryKey: ["astrology", "me"],
    queryFn: API.astrology.getMySafeAstro,
  });

  const {
    data: natalObservations,
    isLoading: loadingNarrative,
    error: errorNarrative,
    refetch: refetchNarrative,
  } = useQuery<NatalResolveResponseItem[]>({
    queryKey: [
      "natal-observations",
      astro?.sun_sign,
      astro?.moon_sign,
      astro?.ascendant_sign,
      astro?.mercury_sign,
      astro?.venus_sign,
      astro?.mars_sign,
      astro?.element_primary,
      astro?.modality_primary,
    ],
    queryFn: () =>
      API.interpretations.resolveNatal({
        sun_sign: astro!.sun_sign,
        moon_sign: astro?.moon_sign,
        ascendant_sign: astro?.ascendant_sign,
        mercury_sign: astro?.mercury_sign,
        venus_sign: astro?.venus_sign,
        mars_sign: astro?.mars_sign,
        element_primary: astro?.element_primary,
        modality_primary: astro?.modality_primary,
        locale: "ka",
      }),
    enabled: !!astro?.sun_sign,
  });

  const [displayName, setDisplayName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState<string>("");
  const [cityId, setCityId] = useState<string | null>(null);
  const [occupation, setOccupation] = useState<string>("");
  const [isDiscoverable, setIsDiscoverable] = useState<boolean>(true);
  const [formInitialized, setFormInitialized] = useState<boolean>(false);

  if (profile && !formInitialized) {
    setDisplayName(profile.display_name || "");
    setFirstName(profile.first_name || "");
    setLastName(profile.last_name || "");
    setBio(profile.bio || "");
    setCity(profile.city || "");
    setCityId(profile.city_id || null);
    setOccupation(profile.occupation || "");
    setIsDiscoverable(profile.is_discoverable ?? true);
    setFormInitialized(true);
  }

  const updateMutation = useMutation({
    mutationFn: (updateData: ProfileUpdate) => API.profiles.updateMyProfile(updateData),
    onSuccess: (updated) => {
      queryClient.setQueryData(["profile", "me"], updated);
    },
  });

  const recalcMutation = useMutation({
    mutationFn: API.astrology.recalculate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["astrology", "me"] });
      setRecalcNotice({
        kind: "success",
        text: "შენი პორტრეტი და მონაცემები წარმატებით გადაითვალა.",
      });
    },
    onError: (err: Error) => {
      setRecalcNotice({
        kind: "error",
        text: err.message || "გადათვლა ვერ მოხერხდა. სცადე ხელახლა.",
      });
    },
  });

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      display_name: displayName,
      first_name: firstName || undefined,
      last_name: lastName || undefined,
      bio,
      city,
      city_id: cityId || undefined,
      occupation,
      is_discoverable: isDiscoverable,
    });
  };

  const getSupportingSignalBadge = (dim: string) => {
    if (!astro) return null;
    switch (dim) {
      case "self.identity": {
        const signKa = formatZodiacSign(astro.sun_sign);
        return signKa ? <Badge variant="astrology" size="sm">მზე · {signKa}</Badge> : null;
      }
      case "self.emotional": {
        const signKa = formatZodiacSign(astro.moon_sign);
        return signKa ? <Badge variant="default" size="sm">მთვარე · {signKa}</Badge> : null;
      }
      case "self.persona": {
        const signKa = formatZodiacSign(astro.ascendant_sign);
        return signKa ? (
          <Badge variant="brand" size="sm">ასცენდენტი · {signKa}</Badge>
        ) : (
          <Badge variant="outline" size="sm">დაბადების დრო უცნობია</Badge>
        );
      }
      case "self.cognition": {
        const signKa = formatZodiacSign(astro.mercury_sign);
        return signKa ? <Badge variant="default" size="sm">მერკური · {signKa}</Badge> : null;
      }
      case "self.relation": {
        const signKa = formatZodiacSign(astro.venus_sign);
        return signKa ? <Badge variant="default" size="sm">ვენერა · {signKa}</Badge> : null;
      }
      case "self.action": {
        const signKa = formatZodiacSign(astro.mars_sign);
        return signKa ? <Badge variant="default" size="sm">მარსი · {signKa}</Badge> : null;
      }
      case "self.element": {
        const elKa = formatElementKa(astro.element_primary);
        return elKa ? <Badge variant="astrology" size="sm">{elKa}</Badge> : null;
      }
      case "self.modality": {
        const modKa = formatModalityKa(astro.modality_primary);
        return modKa ? <Badge variant="default" size="sm">{modKa}</Badge> : null;
      }
      case "self.synthesis":
        return <Badge variant="astrology" size="sm">შინაგანი კონტრასტი</Badge>;
      case "self.verdict":
        return <Badge variant="brand" size="sm">მთავარი ვერდიქტი</Badge>;
      default:
        return null;
    }
  };

  if (loadingProfile && !profile) {
    return <LoadingState message="პროფილის ჩატვირთვა..." />;
  }

  if (errorProfile) {
    return (
      <ErrorState
        error={errorProfile as Error}
        onRetry={() => queryClient.invalidateQueries({ queryKey: ["profile", "me"] })}
      />
    );
  }

  const elementKa = formatElementKa(astro?.element_primary);
  const modalityKa = formatModalityKa(astro?.modality_primary);

  return (
    <div className="me-page">
      {profile && (
        <SocialIdentity
          profile={profile}
          editable
          actions={
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setActiveTab("settings");
                  setTimeout(
                    () => document.getElementById("profile-settings")?.scrollIntoView({ behavior: "smooth" }),
                    0
                  );
                }}
              >
                პროფილის რედაქტირება
              </Button>
              <Button
                variant="ghost"
                onClick={async () => {
                  await signOut();
                  navigate("/auth/login");
                }}
              >
                გასვლა
              </Button>
            </>
          }
        />
      )}

      <div className="me-tabs" role="tablist" aria-label="პროფილის განყოფილებები">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "insights"}
          className={`me-tab-btn${activeTab === "insights" ? " is-active" : ""}`}
          onClick={() => setActiveTab("insights")}
        >
          ჩემი პორტრეტი
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "settings"}
          className={`me-tab-btn${activeTab === "settings" ? " is-active" : ""}`}
          onClick={() => setActiveTab("settings")}
        >
          პარამეტრები
        </button>
      </div>

      {activeTab === "insights" && (
        <section className="me-section" role="tabpanel" aria-label="ჩემი პორტრეტი">
          <div className="me-section-head">
            <h2>შენი პორტრეტი</h2>
            <p>როგორ გხედავს JESTER — ფილტრისა და თავაზიანი ნიღბების გარეშე.</p>
          </div>

          {loadingAstro || loadingNarrative ? (
            <div className="me-insights-grid">
              <Skeleton height="140px" borderRadius="18px" />
              <Skeleton height="140px" borderRadius="18px" />
              <Skeleton height="140px" borderRadius="18px" />
              <Skeleton height="140px" borderRadius="18px" />
            </div>
          ) : errorAstro || errorNarrative ? (
            <ErrorState
              error={(errorAstro || errorNarrative) as Error}
              onRetry={() => {
                queryClient.invalidateQueries({ queryKey: ["astrology", "me"] });
                refetchNarrative();
              }}
            />
          ) : !astro ? (
            <div className="me-empty-natal">
              <h3>დაბადების მონაცემები ჯერ არ შეგიყვანია</h3>
              <p>
                პერსონალური პორტრეტისა და სხვა ადამიანებთან შედარებისთვის დაამატე დაბადების თარიღი და ადგილი.
              </p>
              <Link to="/onboarding/birth-data" style={{ textDecoration: "none" }}>
                <Button variant="brand" size="md">
                  მონაცემების შეყვანა
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {(elementKa || modalityKa) && (
                <div className="me-macro-grid">
                  {elementKa && (
                    <div className="me-macro-card">
                      <span className="me-macro-label">დომინანტური სტიქია</span>
                      <div className="me-macro-value">{elementKa}</div>
                      <p className="me-macro-desc">
                        შენი ბუნებრივი ენერგიის წყარო და ინსტინქტური რეაქციების ფონი.
                      </p>
                    </div>
                  )}
                  {modalityKa && (
                    <div className="me-macro-card">
                      <span className="me-macro-label">ცხოვრების ტემპი</span>
                      <div className="me-macro-value">{modalityKa}</div>
                      <p className="me-macro-desc">
                        როგორ იწყებ საქმეებს, ინარჩუნებ კურსს ან იცვლი მიმართულებას.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="me-insights-grid">
                {(natalObservations || []).map((obs) => {
                  const badge = getSupportingSignalBadge(obs.dimension);
                  const isFeatured = obs.dimension === "self.verdict" || obs.dimension === "self.synthesis";

                  return (
                    <article
                      key={obs.dimension}
                      className={`me-insight-card${isFeatured ? " is-featured" : ""}`}
                    >
                      <div className="me-insight-card-head">
                        <h3>{obs.title}</h3>
                        {badge}
                      </div>
                      <p className="me-insight-card-text">{obs.interpretation?.text}</p>
                    </article>
                  );
                })}
              </div>

              {recalcNotice && (
                <div
                  role={recalcNotice.kind === "error" ? "alert" : "status"}
                  className={`me-inline-notice ${
                    recalcNotice.kind === "error" ? "is-error" : "is-success"
                  }`}
                >
                  {recalcNotice.text}
                </div>
              )}

              <div className="me-footer-bar">
                <span className="me-footer-meta">
                  ბოლოს განახლდა: {new Date(astro.updated_at).toLocaleDateString("ka-GE")}
                </span>
                <div className="me-footer-actions">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/onboarding/birth-data")}
                  >
                    დაბადების მონაცემების შეცვლა
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={recalcMutation.isPending}
                    onClick={() => {
                      setRecalcNotice(null);
                      recalcMutation.mutate();
                    }}
                  >
                    ხელახლა გადათვლა
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === "settings" && (
        <section className="me-section" role="tabpanel" aria-label="პარამეტრები">
          <div className="me-section-head">
            <h2>პროფილის პარამეტრები</h2>
            <p>ეს ინფორმაცია ჩანს შენს საჯარო პროფილზე და აღმოჩენის გვერდზე.</p>
          </div>

          <div className="me-settings-card">
            <form id="profile-settings" className="me-settings-form" onSubmit={handleSaveProfile}>
              <div className="me-form-row">
                <Input
                  label="სახელი"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="მაგ. ნიკა"
                />
                <Input
                  label="გვარი"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="მაგ. იორდანიშვილი"
                />
              </div>

              <Input
                label="საჯარო სახელი"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="როგორ გამოჩნდე სხვებისთვის"
                required
              />

              <div className="me-field-group">
                <label htmlFor="me-bio-input" className="me-field-label">
                  შენ შესახებ
                </label>
                <textarea
                  id="me-bio-input"
                  className="me-textarea"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  placeholder="მოკლედ — რას საქმიანობ, რა გიზიდავს ან რაზე გიყვარს საუბარი…"
                />
              </div>

              <CitySelector
                value={cityId}
                initialDisplayLabel={city}
                onChange={(selected) => {
                  setCityId(selected.city_id);
                  setCity(`${selected.display_name}, ${selected.country_name}`);
                }}
                onClear={() => {
                  setCityId(null);
                  setCity("");
                }}
                label="ქალაქი"
                placeholder="მაგ. თბილისი, ბათუმი, London…"
              />

              <Input
                label="საქმიანობა"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="მაგ. Product Designer"
              />

              <label className="me-discoverable-box" htmlFor="discoverable-checkbox">
                <input
                  type="checkbox"
                  id="discoverable-checkbox"
                  checked={isDiscoverable}
                  onChange={(e) => setIsDiscoverable(e.target.checked)}
                />
                <span>
                  <span className="me-discoverable-title">პროფილი ჩანდეს აღმოჩენაში</span>
                  <span className="me-discoverable-desc">
                    თუ გამორთავ, სხვა მომხმარებლებისთვის შენი პროფილი, ფოტოები და ინტერესები დაიმალება. უკვე გაგზავნილ ჩატებს ან შენახულ კავშირებს ეს არ წაშლის.
                  </span>
                </span>
              </label>

              <div>
                <Button variant="brand" size="md" isLoading={updateMutation.isPending} type="submit">
                  ცვლილებების შენახვა
                </Button>
              </div>

              {updateMutation.isError && (
                <div role="alert" className="me-inline-notice is-error">
                  {updateMutation.error.message}
                </div>
              )}
              {updateMutation.isSuccess && (
                <div role="status" className="me-inline-notice is-success">
                  ცვლილებები შენახულია.
                </div>
              )}
            </form>
          </div>

          <div className="me-birth-card">
            <div>
              <h3>დაბადების მონაცემები</h3>
              <p>დაბადების თარიღი, დრო და ადგილი დაცულია და საჯაროდ არასდროს ჩანს.</p>
            </div>
            <Link to="/onboarding/birth-data" style={{ textDecoration: "none" }}>
              <Button variant="secondary" size="sm">
                მონაცემების შეცვლა
              </Button>
            </Link>
          </div>

          <AccountSafetyCard />
        </section>
      )}
    </div>
  );
};
