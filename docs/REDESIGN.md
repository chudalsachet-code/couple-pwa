# Redesign — Our Roster v212

## Plan
First attempt comfort: one clear job per page, one obvious next action, few words, big taps.

## Information architecture
- **Today** (Home): next shift, money snapshot, due soon, one-line alerts only.
- **Roster**: calendar, shifts, free days, roster photo.
- **Pay** (Money in): hours, estimated pay, rates, payslip check.
- **Bills** (Money out): add transaction, due, goals, budgets, borrowed/lent.
- **Shop**: list, chores, pantry, meals.
- **Alerts**: reminders, documents, car, gifts, weekly summary.
- **More**: grouped Money / Home / Fun / Settings. Search + Help at top.
- **+ Quick add** everywhere: Shift, Bill, Shop item, Reminder, Food, Voice.
- **Search** everywhere: find any feature by plain words.

## Visual system
Warm paper background, ink text, one accent per theme, 24px cards, soft shadow,
floating pill navigation, 52px primary actions, uniform 12/16 spacing,
3-box rows left/centre/right, no blur, no zoom, reduced-motion respected.
Desktop/tablet keep separate tiers in desktop.css; redesign.css is phone-first
and only widens the shell at >=700px.

## Onboarding
First visit per page: one short hint card with one action, dismiss forever.
Empty pages keep their existing empty state plus that action.
Help / tour in More explains each page in one line.

## Preserved
All data, ids, data-tab values, logic, robots, themes, Supabase behaviour.
