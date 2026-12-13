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

2. **Garden Advisor (`GARDEN_ADVISOR`)**
   - Who they are: The certified/expert guide for the Gardener.
   - Role: Guides Gardeners on how to care for plants (watering, sunlight, pests, seasonal care, pruning, kitchen garden tips, and landscaping layout) and provides ongoing guidelines.

## Scope & Change Discipline
- Work strictly inside the **Garden module** only.
- Ask explicit permission before modifying any other module or shared file outside Garden.

## Additional Details Log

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

### 4. Paid Garden Advisors (`GARDEN_ADVISOR`)
- Gardeners who need expert help can hire certified **Paid Garden Advisors**.
- **3 Flexible Pricing Models:**
  1. **Per Consultation** (one-time advice fee)
  2. **Monthly Plan** (ongoing monthly guidance)
  3. **Per Plant Plan** (dedicated care fee per specific plant)

### 5. Unique Visual Design Identity (Distinct from Farmer Dashboard)
- **NOT** a clone of the Farmer dashboard layout.
- **Multi-color Floral Theme:** Roses, daisies, marigolds, tulips, lavender, and lush leaves — featured vividly in the **Profile Header Background** and rich high-contrast card accents.
- **Weather Alerts:** Plant-specific weather alerts (sun, rain, humidity, heat/frost watering guidance).
- **King ID Identity:** Profile card shows the King ID user photo, full name (auto-expanding card for long names), and `Gardener` badge.
- **Appeal:** High-contrast, vibrant, super easy to understand, professional, and loved by families, women, and kids.
