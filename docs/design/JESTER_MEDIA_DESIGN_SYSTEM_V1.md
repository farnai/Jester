# JESTER — Media & Image Format Design System v1

**სტატუსი:** კანონიკური სტანდარტი (`JESTER Media Standard v1`).  
**წყარო კოდში:** `frontend/src/index.css` (`--jester-media-*`), `frontend/src/ui/tokens/media.ts`, `backend/app/profiles/photos.py`.  
**მონათესავე დოკუმენტები:** `docs/design/JESTER_COLOR_DESIGN_SYSTEM_V1.md`, `docs/SOCIAL_PROFILE_MEDIA.md`.

---

## 1. ძირითადი პრინციპი: მხოლოდ 2 კანონიკური ფორმატი

სხვადასხვა ეკრანზე შერეული ზომების („კუბიკები“, უსაშველოდ გრძელი ან მოკლე მოჭრილი ფოტოები) გამოსარიცხად JESTER-ის მთელ აპლიკაციაში მოქმედებს მხოლოდ **ორი** სტანდარტული ფორმატი:

1. **პორტრეტი — `3:4` (`--jester-media-ratio-portrait: 3 / 4`):**
   - გამოიყენება ყველა ბარათზე, პროფილის მთავარ ფოტოზე, გალერეის თამბნეილებზე, ონბორდინგის პრევიუსა და სკელეტონ-ქარდებზე.
   - ფოკუსის წერტილი ყოველთვის არის ზედა-ცენტრალური (`--jester-media-focal-portrait: center 20%`), რათა ადამიანის სახე და თვალები არ მოიჭრას.
2. **ავატარი — `1:1` წრე (`--jester-media-ratio-avatar: 1 / 1`, `border-radius: 9999px`):**
   - გამოიყენება მხოლოდ კომპაქტურ იდენტობის ნიშნებში (`24px` – `72px`: ნავიგაცია, სიის ხედი, კავშირების რიგი, ჩატის სათაური, შედარების ორმაგი ჰედერი და უფოტო ბარათის მონოგრამის წრე).
   - ფოტოიან ავატარზე ასევე სავალდებულოა `object-fit: cover` და `object-position: var(--jester-media-focal-portrait)`.

---

## 2. დიზაინ-სისტემის ტოკენები

### CSS ცვლადები (`frontend/src/index.css`)

| CSS Token | მნიშვნელობა | დანიშნულება |
|---|---|---|
| `--jester-media-ratio-portrait` | `3 / 4` | ყველა პორტრეტული ფოტო-ჩარჩო, თამბნეილი და ფოტო-სკელეტონი |
| `--jester-media-ratio-avatar` | `1 / 1` | წრიული ავატარები (`Avatar`, სია, ჩატი, კავშირები) |
| `--jester-media-focal-portrait` | `center 20%` | სახისა და პორტრეტის ერთიანი ფოკუსირება (`object-position`) |
| `--jester-media-radius-card` | `18px` | ძირითადი პორტრეტისა და ონბორდინგის პრევიუს მომრგვალება |
| `--jester-media-radius-thumb` | `10px` | გალერეის თამბნეილების მომრგვალება |
| `--jester-media-radius-avatar` | `9999px` | წრიული ავატარი |

### TypeScript ტოკენები (`frontend/src/ui/tokens/media.ts`)

ექსპორტირებულია `mediaTokens`-ის სახით `frontend/src/ui/tokens/index.ts`-დან:
- `mediaTokens.ratios`: `{ portrait: '3 / 4', avatar: '1 / 1' }`
- `mediaTokens.focalPoint`: `{ portrait: 'center 20%' }`
- `mediaTokens.avatarSizes`: `{ xs: 24, sm: 32, md: 44, lg: 56, xl: 72 }`
- `mediaTokens.delivery`: `{ maxUploadBytes: 5242880, maxGallerySlots: 6, fullMaxPx: 1600, cardMaxWidth: 720, cardMaxHeight: 900, outputFormat: 'image/webp' }`

---

## 3. ეკრანებისა და კომპონენტების მატრიცა

| ზედაპირი | ფორმატი | ტოკენი / CSS კლასი | მიწოდება (`mediaSize`) |
|---|---|---|---|
| **Home** — ახალი ადამიანები | Portrait `3:4` | `.home-person-photo-wrap` (`--jester-media-ratio-portrait`) | `card` |
| **Discover** — ბარათების ბადე | Portrait `3:4` | `.discover-grid-media`, `.discover-skeleton-media` | `card` |
| **Discover** — სიის ხედი | Avatar `1:1` (`56×56`) | `.discover-list-thumb`, `Avatar` | `card` |
| **Person Profile (`/people/:id`)** — მთავარი ფოტო და თამბნეილები | Portrait `3:4` | `.person-main-photo-stage`, `.person-thumb-btn` | `full` |
| **Personal Profile (`/me`)** — მთავარი ფოტო, თამბნეილები, რედაქტორი | Portrait `3:4` | `.social-portrait`, `.social-thumbnails button`, `.social-mini-photo` | `full` |
| **Onboarding** — ფოტოს ნაბიჯი | Portrait `3:4` (`156px` სიგანე) | `ProfilePhotoStep` (`--jester-media-ratio-portrait`) | `full` |
| **Connections / Messages / Chat** | Avatar `1:1` (`40–52px`) | `.messaging-avatar` | `card` |
| **Compare / Why Header** | Avatar `1:1` (`56px`, `44px`) | `Avatar size="lg" \| "md"` | `full` / `card` |

---

## 4. სერვერული დამუშავება და უსაფრთხოება

1. **ატვირთვა (`POST /v1/profiles/me/photos`):**
   - ფორმატები: JPEG, PNG, WebP, GIF; მაქს. ზომა `5 MB`; მაქს. 6 ფოტო პროფილზე (`<= 25M` პიქსელი).
   - სერვერი ასწორებს EXIF ორიენტაციას (`exif_transpose`), შლის EXIF/GPS მეტამონაცემებს, ზღუდავს მაქსიმალურ მხარეს `1600×1600`-მდე და ინახავს WebP (`quality=85`) ფორმატში.
2. **მიწოდება (`GET /v1/profiles/{owner}/photos/{photo_id}/content`):**
   - `size=full`: ორიგინალი შენახული WebP (`<= 1600px`).
   - `size=card`: ბარათებისა და სიებისთვის შემცირებული WebP (`<= 720×900`, `quality=80`).
   - `ProfileImage` ავტორიზებული Bearer მოთხოვნით ქმნის დროებით `blob:` URL-ს და ხსნის მეხსიერებიდან unmount/logout-ზე; ტოკენი არასდროს ხვდება URL-ში.
3. **უფოტო და ჩავარდნილი ფოტოს მდგომარეობა:**
   - უფოტო ბარათზე კონტეინერი ინარჩუნებს **იმავე** კანონიკურ პროპორციას (`3:4`) და აჩვენებს თბილ მონოგრამულ ავატარს ინიციალებით — ცარიელი ნაცრისფერი ყუთი ან მუქი გრადიენტი აკრძალულია.
   - თუ ფოტოს ჩატვირთვა ჩავარდა (`onError`), კომპონენტი გადადის უფოტო მონოგრამულ მდგომარეობაზე ჩარჩოს ზომის შეცვლის გარეშე.

---

## 5. აკრძალული პრაქტიკები & ავტომატური დაცვა

- **აკრძალულია** `1:1` კვადრატული ფოტო-თამბნეილები (`.social-thumbnails button`), ფიქსირებულ-სიმაღლიანი ჰორიზონტალური ფოტო-ბლოკები (`height: 220px`), ან შერეული `4 / 5`, `4 / 4.5`, `4 / 4`, `4 / 3` პროპორციები მობილურსა თუ დესკტოპზე.
- **აკრძალულია** `<img>` ტეგის პირდაპირი გამოყენება დაცული `/v1/profiles/.../photos/.../content` ბმულებისთვის — ყოველთვის გამოიყენე `ProfileImage`.
- ფორმატების დაცვა იტესტება ავტომატურად ფაილით `frontend/src/shared/ui/__tests__/mediaFormatGuard.test.ts`.
