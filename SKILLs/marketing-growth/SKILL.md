---
name: marketing-growth
description: Build evidence-backed marketing and customer-acquisition workflows for product launches, overseas lead discovery, competitor research, positioning, and outbound content. Use this skill whenever the user asks to find customers, identify overseas companies, research competitors, write LinkedIn/X posts or cold emails, score leads, or turn a product brief into a repeatable growth workflow.
official: true
version: 1.0.0
---

# Marketing and customer acquisition

Turn a product brief into a focused acquisition package that a person can review and use immediately. Keep research, scoring, copywriting, and follow-up tasks in the same deliverable so the user can move from a target list to a safe first contact without rebuilding the context.

## Workflow

1. Extract the product, ideal customer profile, geography, industry, company-size range, buying trigger, exclusions, and proof points from the supplied files. State the assumptions that materially affect the search.
2. When current companies, pricing, roles, or market events are requested, use `web_search` and `web_fetch` to verify them. Prefer the company's own site, product pages, job pages, regulatory filings, and reputable industry sources. Attach a source URL and access date to each material claim.
3. Normalize company names and domains before scoring. Deduplicate by canonical domain, retain the strongest source record, and mark missing evidence instead of filling gaps with guesses.
4. Score each lead from 0 to 100 using the same rubric. Use fit (0–40), buying signal (0–30), reachable reason (0–20), and evidence quality (0–10). Explain the score in one sentence and label confidence as high, medium, or low.
5. Write a specific contact reason grounded in the evidence. Do not invent a person's name, email address, budget, tool stack, or business result.
6. Produce channel-ready drafts for the requested language and channel. Personalize from the evidence, keep claims verifiable, and include a clear opt-out for cold email where appropriate.
7. Create a short follow-up queue with an owner, next action, suggested delay, and the evidence that should be checked before sending.

## Deliverables

For lead discovery, return these sections in order.

1. Search assumptions and query plan
2. Ranked lead table with company, country, canonical domain, fit summary, buying signal, score, confidence, contact reason, and source URLs
3. Personalized first-touch drafts for the requested channel
4. Follow-up queue and open verification items

For competitor research, include a dated comparison table covering positioning, target customer, pricing or pricing model, distribution, strengths, weaknesses, and a clearly sourced opportunity map.

For content production, provide a message matrix first, then the final LinkedIn, X, email, or landing-page drafts. Keep a claim-to-source table for non-obvious product or market claims.

If the user asks for Excel or CSV, include a machine-readable table with stable column names and a human-readable summary. If a file-writing skill is available, use it to create the workbook.

## Safety and approval

Generate drafts only. Never send an email, direct message, connection request, or form submission as part of this skill. If the user later asks to send an approved draft, show the final recipient, subject, sender account, and body for confirmation before invoking an email or connector skill.

Do not scrape behind logins, bypass access controls, collect sensitive personal data, or infer private contact details. Prefer public company-level information and professional role pages.
