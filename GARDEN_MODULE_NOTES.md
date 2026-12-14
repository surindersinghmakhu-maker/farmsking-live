# Garden Module Specification Notes

> Permanent living spec for the **Garden Module**. Update this file as new requirements are shared.

## Core Rule: Strictly 2 Distinct Parts

1. **Gardener (`GARDENER`)**
   - Who they are: Anyone who loves gardening and plants **flowers, fruit plants, and decorative/ornamental plants** at **home, office, or park**.
   - Also includes people who maintain a **kitchen garden** or want **landscaping** in their empty space.
   - Dashboard identity:
     - Uses the **King ID user's photo** (`user.photoUrl`) and name (`user.name`).
     - Shows **`Gardener`** clearly underneath the name.
     - Profile card auto-expands cleanly when the name is long.
     - Aesthetic direction: Warm, joyful, colorful **pastel botanical + cute 3D plant icons** design that appeals to **families, women, and kids**.

2. **Advisor (`GARDEN_ADVISOR` — formerly Garden Advisor)**
   - Official naming rule: Only the Garden module uses the title **`Advisor`** (do NOT call Crop Doctors "Crop Advisor").
   - Who they are: The certified/expert guide for the Gardener.
   - Role: Guides Gardeners on how to care for plants (watering, sunlight, pests, seasonal care, pruning, kitchen garden tips, and landscaping layout) and provides ongoing guidelines.

## Official Role Naming Standard
- **Crop side (Farmers):** **`Crop Doctor`** *(never "Crop Advisor")*
- **Garden side (Gardeners):** **`Advisor`** *(short & clean, representing Garden Advisor)*
- **Common Umbrella Word (Plant + Tree + Garden):** **`Planting`** *(locked)*
- **Bottom Tabs (`GARDENER`):** **`Home`** | **`Planting`** *(all deep logs, expenses, dates, growth photos & activities)* | **`Shop`** *(Store)* | **`More`** — `Accounts` tab hidden for Gardener only (kept 100% intact for Farmer).
- **Home Interaction:** Tapping any card in **`My Plants`** updates the **`Growth Timeline`** right below it on Home; **`Full Log →`** opens the matching category tab inside **`Planting`**.
- **3 Main Tabs (one shadowed line):** **`Plant`** | **`Tree`** | **`Garden`**

### 6. Category → Subcategory → Type → Planting Name Taxonomy
- **Official DB/Record Name:** **`Planting`**
- **Form Control UX Standard (mandatory):**
  - **2 options** → **Option Buttons** (segmented side-by-side buttons)
  - **>2 options** → **Dropdown Menu** (clean modal picker with checkmarks)
- **Category (Dropdown, includes `Other` custom textbox):**
  1. **`Plant`** (`SINGLE_PLANT`) → Subcategory Dropdown (`Flowering`, `Decorative / Foliage`, `Indoor / Air Purifying`, `Medicinal / Herbal`, `Succulent & Cactus`, `Bonsai`, `Climber / Creeper`, `Vegetable / Kitchen Herb`, `Fruit (Potted)`, `Aquatic / Water Plant`, `Sacred / Vastu`, `Other`) + **Type Option Buttons:** **`Indoor`** | **`Outdoor`**
  2. **`Tree`** (`TREE`) → Subcategory Dropdown (`Fruit Tree`, `Shade Tree`, `Forest Tree`, `Ornamental / Flowering`, `Avenue / Roadside`, `Timber / Wood`, `Sacred / Religious`, `Medicinal Tree`, `Palm Tree`, `Evergreen / Hedge`, `Other`) + **Type Dropdown:** `Fruit`, `Shade`, `Forest`, `Ornamental`, `Medicinal`, `Sacred`, `Timber`, `Other`
  3. **`Garden`** (`GARDEN`) → Subcategory Dropdown (`Home Garden`, `Kitchen Garden`, `Balcony / Terrace`, `Open Garden`, `School Garden`, `Office Garden`, `Public / Park Garden`, `Vertical / Wall Garden`, `Indoor Garden`, `Landscape Space`, `Other`)
  4. **`Other`** (user types custom category & subcategory)
- **Planting Name textbox** is placed **last** in the form (e.g., `Rose`, `Mango`, `Tulsi`, `Balcony Garden`).

## Scope & Change Discipline
- Work strictly inside the **Garden module** only.
- **Web & Mobile App Parity (Mandatory):** Every Garden module change must be made to work cleanly on **both Web (`farmsking.in`) and Mobile App (Android/iOS)** simultaneously.
- Ask explicit permission before modifying any other module or shared file outside Garden.

### 8. `Planting` Tab (Full Lifecycle Hub — Next to `Home`)
- **Home** shows only a clean overview; **`Planting`** holds full Planting details:
  - **Expense & Optional Income Balance** *(NO full Farmer Bahi-Khata / Accounts)*: tracks Planting expenses (`pot`, `soil`, `fertilizer`, `care`), optional income (e.g., selling fruits/vegetables), and computes **Net Balance (`Income - Expense`)**.
  - **Full Activity & Task History Logs** (`Done`, `Skipped`, `Auto-Skip`).
  - **Past / Completed Plantings History** section at the bottom for finished plants.
  - **A4 PDF Statement Download** (`210mm × 297mm`, `@page { size: A4; margin: 12mm 15mm; }`, `page-break-inside: avoid`).

### 1. Plant Records ("My Plants" — Separate Record per Plant / Space)
Just like Farmer has Crops, Gardener adds individual plants, gardens, or kitchen garden items with full details:
- **Plant Name & Category** (Flowers, Fruit Plants, Decorative, Kitchen Garden / Herbs)
- **Variety**
- **Bought From / Nursery Name**
- **Purchase & Planting Date**
- **Price / Cost**
- **Planting Method & Soil Details** (pot/ground/balcony/office/park)
- **Nursery Care Notes** (all care advice given by the nursery seller at purchase time)

### 2. Automatic Care Schedule & Notifications
- Automatically attached to each plant record.
- Sends timely notifications for:
  - **Watering** reminders
  - **Fertilizer** reminders (**when** to apply & **which** fertilizer)
  - Other care / seasonal guidelines

### 3. Plant Growth Gallery & History Log (Admin-Controlled Limits)
- **Day 1 Photo:** baby plant, purchase at nursery, or planting day photo.
- **Ongoing Growth Photos:** weekly photo uploads (e.g., **1 photo/week** or **2 photos/week**).
- **Admin Permission Control:** Admin sets how many photos per week a Gardener is allowed to upload.
- Maintains a full dated **log & visual timeline history** for every plant.

### 4. Paid Advisors (`GARDEN_ADVISOR`)
- Home dashboard shows a clean **`Get Consult`** card only.
- Tapping **`Get Consult`** opens the **Advisors List** (`/garden/advisors`).
- Flow: Gardener checks each Advisor's **star rating** → taps an Advisor → views their **fee** → pays the fee *(post-payment service delivery workflow to be defined next)*.
- **3 Flexible Pricing Models:**
  1. **Per Consultation** (one-time advice fee)
  2. **Monthly Plan** (ongoing monthly guidance)
  3. **Per Plant Plan** (dedicated care fee per specific plant)

### 7. `Care Today` Tasks, Advisor Dose & Store Coupon Commission Flow
- **Table Format (`Care Today`):** Shows columns **`Task`** | **`Date`** | **`Action`** (`Done` / `Skip` buttons).
- **Self-Added Tasks:** Gardeners can tap **`+ Add Task`** inside `Care Today` to attach custom care tasks to any Planting (`Plant` / `Tree` / `Garden`).
- **Advisor-Added Tasks:** Paid **Advisors** can also push tasks directly into the Gardener's `Care Today` list.
- **Dose Prescription:** Advisor can attach an exact **dose** (e.g., `5ml Neem Oil / 1L Water` or `50g Vermicompost`).
- **Store Item Link + Coupon Code:** Advisor can select a **Store product** and share its link **with the Advisor's coupon code auto-applied**:
  - Gardener gets a **discount** on checkout.
  - Advisor earns a **commission** on every completed purchase.
- **Pending & Auto-Skip Accountability Rule:**
  - When a task's date passes, it remains **`Pending`** / **`Overdue`** for **2–3 days**.
  - After **3 days** (or when the next task cycle arrives), any ignored pending task is **automatically marked `AUTO_SKIPPED`**.
  - Every **`Done`**, **`Skip`**, and **`Auto-Skip`** event is permanently recorded in the **Planting's task history log**.

### 5. Unique Visual Design Identity (Distinct from Farmer Dashboard)
- **NOT** a clone of the Farmer dashboard layout.
- **Multi-color Floral Theme:** Roses, daisies, marigolds, tulips, lavender, and lush leaves — featured vividly in the **Profile Header Background** and rich high-contrast card accents.
- **Weather Alerts:** Plant-specific weather alerts (sun, rain, humidity, heat/frost watering guidance).
- **King ID Identity:** Profile card shows the King ID user photo, full name (auto-expanding card for long names), and `Gardener` badge.
- **Appeal:** High-contrast, vibrant, super easy to understand, professional, and loved by families, women, and kids.
