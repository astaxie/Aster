import { ScenarioPackageId } from '../../scenario/constants';
import { FeaturedSkillId } from '../../skills/constants';
import {
  HomeShowcaseCategoryId,
  type HomeShowcaseExample,
  type HomeShowcaseFilterOption,
  ShowcaseAccent,
  type ShowcaseOptionGroup,
  ShowcasePreviewKind,
} from '../constants';

const PRODUCT_BRIEF = `# Aster product brief

Aster is a desktop AI agent for local projects, files, browser previews, scheduled tasks, and rich deliverables.

Target users
- Small product and consulting teams that need research, data work, documents, and lightweight automation
- Teams that want local project context and reviewable outputs

Priority markets
- North America, the United Kingdom, Australia, and Singapore

Proof points
- Local workspace context
- Reviewable drafts before external actions
- Scheduled tasks and reusable skills

Do not claim customer numbers, revenue, or integrations that are not present in public sources.`;

export const MARKETING_FILTERS: HomeShowcaseFilterOption[] = [
  { id: 'all', label: { zh: '全部', en: 'All' } },
  { id: 'lead-gen', label: { zh: '找客户', en: 'Lead generation' } },
  { id: 'competitive', label: { zh: '竞品情报', en: 'Competitive intel' } },
  { id: 'content', label: { zh: '获客内容', en: 'Acquisition content' } },
];

const TARGET_MARKET_GROUP: ShowcaseOptionGroup = {
  id: 'target-market',
  label: { zh: '目标市场', en: 'Target market' },
  defaultChoiceId: 'north-america',
  choices: [
    {
      id: 'north-america',
      label: { zh: '北美', en: 'North America' },
      promptFragment: {
        zh: '优先搜索美国和加拿大的公司，并说明每家公司与产品的匹配理由。',
        en: 'Prioritize companies in the United States and Canada, and explain why each company fits the product.',
      },
    },
    {
      id: 'europe',
      label: { zh: '英国与欧洲', en: 'UK & Europe' },
      promptFragment: {
        zh: '优先搜索英国、德国、法国和北欧公司，并说明每家公司与产品的匹配理由。',
        en: 'Prioritize companies in the UK, Germany, France, and the Nordics, and explain why each company fits the product.',
      },
    },
    {
      id: 'asia-pacific',
      label: { zh: '亚太', en: 'Asia Pacific' },
      promptFragment: {
        zh: '优先搜索新加坡、澳大利亚、日本和韩国公司，并说明每家公司与产品的匹配理由。',
        en: 'Prioritize companies in Singapore, Australia, Japan, and South Korea, and explain why each company fits the product.',
      },
    },
  ],
};

const LEAD_OUTPUT_GROUP: ShowcaseOptionGroup = {
  id: 'lead-output',
  label: { zh: '交付内容', en: 'Deliverables' },
  defaultChoiceId: 'table-and-drafts',
  choices: [
    {
      id: 'table-and-drafts',
      label: { zh: '线索表 + 触达草稿', en: 'Lead table + outreach drafts' },
      promptFragment: {
        zh: '输出可编辑 Excel 线索表，并为前 10 家公司生成个性化 LinkedIn 私信和冷邮件草稿。所有外发动作只生成草稿，等待我审批。',
        en: 'Deliver an editable Excel lead table and personalized LinkedIn and cold-email drafts for the top 10 companies. Draft external messages only and wait for my approval.',
      },
      extraSkillIds: ['xlsx'],
    },
    {
      id: 'table-only',
      label: { zh: '只要线索表', en: 'Lead table only' },
      promptFragment: {
        zh: '只输出排序后的 Excel 线索表、评分解释、证据链接和下一步建议，不生成或发送外部消息。',
        en: 'Deliver only a ranked Excel lead table with score explanations, evidence links, and next-step suggestions. Do not create or send external messages.',
      },
      extraSkillIds: ['xlsx'],
    },
  ],
};

const COMPETITOR_OUTPUT_GROUP: ShowcaseOptionGroup = {
  id: 'competitor-output',
  label: { zh: '研究交付', en: 'Research deliverable' },
  defaultChoiceId: 'matrix-and-opportunities',
  choices: [
    {
      id: 'matrix-and-opportunities',
      label: { zh: '对比矩阵 + 切入机会', en: 'Matrix + opportunity map' },
      promptFragment: {
        zh: '输出带来源链接的竞品对比矩阵、定位空白、可切入客户类型和 3 条可验证的获客建议，并整理成 Excel。',
        en: 'Deliver a sourced competitor matrix, positioning gaps, reachable customer types, and 3 verifiable acquisition ideas in an Excel workbook.',
      },
      extraSkillIds: ['xlsx'],
    },
    {
      id: 'brief-only',
      label: { zh: '一页决策简报', en: 'One-page decision brief' },
      promptFragment: {
        zh: '把核心结论压缩成一页中文决策简报，保留关键来源和待验证问题。',
        en: 'Condense the findings into a one-page decision brief with key sources and open verification questions.',
      },
      extraSkillIds: ['docx'],
    },
  ],
};

const CONTENT_CHANNEL_GROUP: ShowcaseOptionGroup = {
  id: 'content-channel',
  label: { zh: '首轮渠道', en: 'First-touch channels' },
  defaultChoiceId: 'linkedin-email',
  choices: [
    {
      id: 'linkedin-email',
      label: { zh: 'LinkedIn + 冷邮件', en: 'LinkedIn + cold email' },
      promptFragment: {
        zh: '生成 3 条 LinkedIn 帖子、2 条个性化私信和 2 封冷邮件，分别适配发现、考虑和首次触达阶段。',
        en: 'Generate 3 LinkedIn posts, 2 personalized messages, and 2 cold emails for discovery, consideration, and first-touch stages.',
      },
      extraSkillIds: ['docx'],
    },
    {
      id: 'x-email',
      label: { zh: 'X + 冷邮件', en: 'X + cold email' },
      promptFragment: {
        zh: '生成 5 条 X 帖子串、2 条私信和 2 封冷邮件，控制在适合移动端阅读的长度。',
        en: 'Generate a 5-post X thread, 2 direct messages, and 2 cold emails sized for mobile reading.',
      },
      extraSkillIds: ['docx'],
    },
    {
      id: 'content-calendar',
      label: { zh: '一周内容日历', en: 'One-week content calendar' },
      promptFragment: {
        zh: '生成 7 天内容日历，包含主题、开头钩子、正文、行动号召和可复用素材清单。',
        en: 'Generate a 7-day content calendar with topics, hooks, copy, calls to action, and a reusable asset checklist.',
      },
      extraSkillIds: ['xlsx'],
    },
  ],
};

export const MARKETING_EXAMPLES: HomeShowcaseExample[] = [
  {
    id: 'marketing-overseas-lead-radar',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'lead-gen',
    accent: ShowcaseAccent.Blue,
    title: { zh: '海外客户雷达', en: 'Overseas Lead Radar' },
    subtitle: { zh: '找公司、找信号、排优先级', en: 'Find, verify, and rank accounts' },
    badge: { zh: '一键生成线索表', en: 'One-click lead table' },
    description: {
      zh: '上传产品介绍，搜索目标市场里的真实公司，按匹配度、购买信号和证据质量排序，并生成首轮触达草稿。',
      en: 'Upload a product brief to find real companies in your target market, rank them by fit and buying signals, and draft first-touch outreach.',
    },
    skillId: FeaturedSkillId.MarketingGrowth,
    scenarioPackageId: ScenarioPackageId.MarketingGrowth,
    acceptsUpload: true,
    uploadAccept: '.pdf,.docx,.md,.txt',
    uploadHint: { zh: '上传产品介绍、客户案例或 ICP 文档（最多 5 个文件）', en: 'Upload a product brief, case study, or ICP document (up to 5 files)' },
    customSlot: {
      label: { zh: '补充目标客户和市场（可选）', en: 'Target customer and market (optional)' },
      placeholder: { zh: '例如：寻找 50 家美国 SaaS 公司，优先 50–500 人、最近正在扩充 AI 团队的公司', en: 'e.g. Find 50 US SaaS companies with 50–500 employees that recently expanded AI teams' },
      demoValue: { zh: '基于 Aster 产品简介，寻找 20 家北美潜在客户并生成首轮触达草稿', en: 'Use the Aster brief to find 20 North American prospects and draft first-touch outreach' },
      multiline: true,
    },
    optionGroups: [TARGET_MARKET_GROUP, LEAD_OUTPUT_GROUP],
    demoPrompt: {
      zh: `读取附件《Aster 产品简介》，在北美寻找 20 家可能需要本地 AI 工作流和可审阅交付物的公司。
要求：
1. 优先选择公开资料显示正在扩充 AI、自动化或研发效率团队的公司
2. 为每家公司记录国家、公司官网、触发信号、匹配理由、证据链接和 0–100 分线索评分
3. 对前 10 家公司生成个性化 LinkedIn 私信和冷邮件草稿
4. 只生成草稿，不发送任何外部消息。`,
      en: `Read the attached Aster product brief and find 20 North American companies that may need local AI workflows and reviewable deliverables.
Requirements:
1. Prioritize companies whose public information shows AI, automation, or engineering-productivity hiring signals
2. Record country, company website, trigger signal, fit reason, evidence URLs, and a 0–100 lead score for every company
3. Draft a personalized LinkedIn message and cold email for the top 10 companies
4. Create drafts only and do not send external messages.`,
    },
    customPromptTemplate: {
      zh: `读取我上传的产品资料，帮我找到符合以下条件的海外客户：{{input}}
请用公开来源验证公司和购买信号，去重后按匹配度排序，输出线索表、证据链接、联系理由和首轮触达草稿。所有外发动作只生成草稿，等待审批。`,
      en: `Read my uploaded product materials and find overseas prospects matching these criteria: {{input}}
Verify companies and buying signals with public sources, deduplicate them, rank by fit, and deliver a lead table, evidence URLs, contact reasons, and first-touch drafts. Create drafts only and wait for approval before any external action.`,
    },
    sampleFiles: [
      {
        name: 'aster-product-brief.md',
        mimeType: 'text/markdown',
        content: PRODUCT_BRIEF,
        previewLines: [
          { zh: 'Aster：桌面端 AI Agent，面向本地项目、文件和可审阅交付物', en: 'Aster: a desktop AI agent for local projects, files, and reviewable deliverables' },
          { zh: '优先市场：北美、英国、澳大利亚、新加坡', en: 'Priority markets: North America, the UK, Australia, and Singapore' },
          { zh: '禁止虚构客户数量、收入和未公开的集成能力', en: 'Do not invent customer numbers, revenue, or undisclosed integrations' },
        ],
      },
    ],
    preview: {
      kind: ShowcasePreviewKind.ResearchReport,
      sourceCount: 18,
      kicker: { zh: '公开公司资料 · 线索评分', en: 'Public company data · Lead scoring' },
      headline: { zh: '从搜索结果到下一封邮件', en: 'From search results to the next email' },
      summary: { zh: '每条线索都保留来源、触发信号和联系理由，方便你快速审核并决定下一步。', en: 'Every lead keeps its source, trigger signal, and contact reason so you can review and decide the next action quickly.' },
      tableHeaders: [
        { zh: '公司', en: 'Company' },
        { zh: '信号', en: 'Signal' },
        { zh: '评分', en: 'Score' },
      ],
      tableRows: [
        { cells: [{ zh: 'Northstar Labs', en: 'Northstar Labs' }, { zh: '招聘 AI 工程师', en: 'Hiring AI engineers' }, { zh: '92 / 高', en: '92 / High' }], highlight: true },
        { cells: [{ zh: 'OrbitDesk', en: 'OrbitDesk' }, { zh: '发布自动化产品', en: 'Launched automation product' }, { zh: '84 / 中', en: '84 / Medium' }] },
        { cells: [{ zh: 'Harbor Systems', en: 'Harbor Systems' }, { zh: '扩充研发团队', en: 'Expanding engineering' }, { zh: '78 / 中', en: '78 / Medium' }] },
      ],
      citations: [
        { zh: '官网与产品页', en: 'Company sites' },
        { zh: '招聘页', en: 'Job pages' },
        { zh: '待人工审核', en: 'Human review' },
      ],
    },
  },
  {
    id: 'marketing-competitor-intelligence',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'competitive',
    accent: ShowcaseAccent.Violet,
    title: { zh: '海外竞品情报', en: 'Global Competitor Intel' },
    subtitle: { zh: '看定位、价格和可切入空白', en: 'Positioning, pricing, and gaps' },
    badge: { zh: '带来源的对比矩阵', en: 'Sourced comparison matrix' },
    description: {
      zh: '输入产品赛道或上传资料，快速整理海外竞品、价格模式、客户画像和定位空白，直接产出下一步获客机会。',
      en: 'Enter a product category or upload your materials to map global competitors, pricing models, customer profiles, positioning gaps, and acquisition opportunities.',
    },
    skillId: FeaturedSkillId.MarketingGrowth,
    scenarioPackageId: ScenarioPackageId.MarketingGrowth,
    acceptsUpload: true,
    uploadAccept: '.pdf,.docx,.md,.txt',
    uploadHint: { zh: '上传产品资料、竞品名单或销售访谈笔记（可选）', en: 'Upload product materials, a competitor list, or sales notes (optional)' },
    customSlot: {
      label: { zh: '研究赛道或竞品范围', en: 'Category or competitor scope' },
      placeholder: { zh: '例如：研究 10 个海外 AI 客户支持产品，重点看定价和中小企业切入机会', en: 'e.g. Research 10 global AI customer-support products, focusing on pricing and SMB entry points' },
      demoValue: { zh: '研究 10 个海外桌面 AI Agent，比较定位、价格、交付形态和可切入客户', en: 'Research 10 global desktop AI agents across positioning, pricing, delivery, and reachable customers' },
      multiline: true,
    },
    optionGroups: [COMPETITOR_OUTPUT_GROUP],
    demoPrompt: {
      zh: `研究 10 个海外桌面 AI Agent 产品，输出带来源链接的对比矩阵。
请覆盖：定位、目标客户、价格或收费模式、核心能力、公开客户证据、分发渠道、优势、限制、适合 Aster 切入的客户类型。
最后给出 3 条可验证的获客假设和一份 20 家潜在客户名单。`,
      en: `Research 10 global desktop AI agent products and deliver a sourced comparison matrix.
Cover positioning, target customers, pricing or business model, core capabilities, public customer evidence, distribution, strengths, limitations, and customer types Aster could reach.
Finish with 3 testable acquisition hypotheses and a list of 20 potential accounts.`,
    },
    customPromptTemplate: {
      zh: `围绕以下赛道或竞品范围做一份海外竞品情报：{{input}}
优先使用官网、产品页、定价页和公开客户证据，标注信息日期与不确定项。输出竞品对比矩阵、定位空白、可切入客户类型和可验证的获客建议。`,
      en: `Build global competitor intelligence for this category or competitor scope: {{input}}
Prioritize company sites, product pages, pricing pages, and public customer evidence. Mark dates and uncertainties. Deliver a competitor matrix, positioning gaps, reachable customer types, and testable acquisition ideas.`,
    },
    sampleFiles: [
      {
        name: 'competitor-research-brief.md',
        mimeType: 'text/markdown',
        content: '# Research brief\n\nCategory: desktop AI agents for small teams\n\nQuestions:\n- Which products combine local context and browser workflows?\n- Which pricing models are transparent?\n- Where do teams still need reviewable outputs and scheduled work?\n',
        previewLines: [
          { zh: '赛道：面向小团队的桌面 AI Agent', en: 'Category: desktop AI agents for small teams' },
          { zh: '重点：本地上下文、浏览器工作流和透明定价', en: 'Focus: local context, browser workflows, and transparent pricing' },
        ],
      },
    ],
    preview: {
      kind: ShowcasePreviewKind.ResearchReport,
      sourceCount: 26,
      kicker: { zh: '官网、定价页与客户证据', en: 'Sites, pricing pages, and customer evidence' },
      headline: { zh: '比较市场，也找到切入口', en: 'Compare the market and find an entry point' },
      summary: { zh: '把公开信息按同一口径整理，区分事实、推断和待验证问题，避免把竞品宣传语当成结论。', en: 'Normalize public information, separate facts from inferences, and flag open questions instead of treating marketing claims as conclusions.' },
      tableHeaders: [
        { zh: '产品', en: 'Product' },
        { zh: '价格', en: 'Pricing' },
        { zh: '空白', en: 'Gap' },
      ],
      tableRows: [
        { cells: [{ zh: 'Atlas Desk', en: 'Atlas Desk' }, { zh: '按席位', en: 'Per seat' }, { zh: '本地交付证据少', en: 'Limited local proof' }], highlight: true },
        { cells: [{ zh: 'Workbench AI', en: 'Workbench AI' }, { zh: '分层套餐', en: 'Tiered plans' }, { zh: '小团队上手成本高', en: 'High SMB setup cost' }] },
        { cells: [{ zh: 'FlowPilot', en: 'FlowPilot' }, { zh: '按用量', en: 'Usage based' }, { zh: '定时交付较弱', en: 'Weak scheduled delivery' }] },
      ],
      citations: [
        { zh: '官网与定价页', en: 'Sites & pricing' },
        { zh: '公开案例', en: 'Public cases' },
        { zh: '机会假设', en: 'Opportunity hypotheses' },
      ],
    },
  },
  {
    id: 'marketing-content-pack',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'content',
    accent: ShowcaseAccent.Rose,
    title: { zh: '获客内容一键包', en: 'Acquisition Content Pack' },
    subtitle: { zh: '一份资料，多渠道触达', en: 'One brief, multiple channels' },
    badge: { zh: '生成可审核草稿', en: 'Reviewable drafts' },
    description: {
      zh: '把产品资料改成 LinkedIn、X、冷邮件和落地页文案，统一受众、证据和行动号召，避免每个平台重新起稿。',
      en: 'Turn a product brief into LinkedIn, X, cold-email, and landing-page copy with one audience, evidence set, and call to action.',
    },
    skillId: FeaturedSkillId.MarketingGrowth,
    scenarioPackageId: ScenarioPackageId.MarketingGrowth,
    acceptsUpload: true,
    uploadAccept: '.pdf,.docx,.md,.txt',
    uploadHint: { zh: '上传产品介绍、客户案例、发布说明或品牌语气示例', en: 'Upload a product brief, case study, launch note, or tone example' },
    customSlot: {
      label: { zh: '告诉我受众和本次目标', en: 'Audience and campaign goal' },
      placeholder: { zh: '例如：面向北美 20–100 人的产品团队，目标是预约 15 分钟演示', en: 'e.g. Target North American product teams of 20–100 people and book 15-minute demos' },
      demoValue: { zh: '面向北美小团队，围绕 Aster 的本地上下文与可审阅交付物制作一周获客内容', en: 'Create one week of acquisition content for North American small teams around Aster’s local context and reviewable deliverables' },
      multiline: true,
    },
    optionGroups: [CONTENT_CHANNEL_GROUP],
    demoPrompt: {
      zh: `读取附件《Aster 产品简介》，面向北美 20–100 人的产品与咨询团队，制作一周获客内容。
请交付：
1. 3 条 LinkedIn 帖子，分别强调本地项目上下文、可审阅交付物和定时任务
2. 2 条个性化私信和 2 封冷邮件
3. 每条内容标注受众阶段、核心证据、行动号召和需要人工确认的事实
4. 所有外发内容只生成草稿，不发送。`,
      en: `Read the attached Aster product brief and create one week of acquisition content for North American product and consulting teams with 20–100 employees.
Deliver:
1. Three LinkedIn posts focused on local project context, reviewable deliverables, and scheduled tasks
2. Two personalized direct messages and two cold emails
3. Label audience stage, supporting evidence, call to action, and facts that need human review
4. Create external content drafts only and do not send anything.`,
    },
    customPromptTemplate: {
      zh: `根据我上传的产品资料，为以下受众和目标制作获客内容：{{input}}
先给出信息主线和证据清单，再分别输出 LinkedIn、X、冷邮件或落地页草稿。每条内容都要保留可核验依据，所有外发动作只生成草稿。`,
      en: `Use my uploaded product materials to create acquisition content for this audience and goal: {{input}}
Start with the message angle and evidence list, then write LinkedIn, X, cold-email, or landing-page drafts. Keep verifiable support for every claim and create drafts only.`,
    },
    sampleFiles: [
      {
        name: 'aster-product-brief.md',
        mimeType: 'text/markdown',
        content: PRODUCT_BRIEF,
        previewLines: [
          { zh: '可用主线：本地上下文、可审阅草稿、定时任务', en: 'Message angles: local context, reviewable drafts, scheduled tasks' },
          { zh: '目标：让读者预约演示或提交工作流场景', en: 'Goal: book a demo or share a workflow use case' },
        ],
      },
    ],
    preview: {
      kind: ShowcasePreviewKind.DocumentTransform,
      docTypeBadge: { zh: '多渠道内容包', en: 'Multi-channel content pack' },
      docTitle: { zh: '一周获客内容草稿', en: 'One-week acquisition draft' },
      sections: [
        { heading: { zh: '信息主线', en: 'Message angle' }, items: [{ zh: '本地项目上下文让研究与交付保持在同一工作流', en: 'Local project context keeps research and delivery in one workflow' }], tone: 'success' },
        { heading: { zh: '首轮触达', en: 'First touch' }, items: [{ zh: 'LinkedIn 帖子 × 3', en: '3 LinkedIn posts' }, { zh: '个性化私信 × 2', en: '2 personalized messages' }, { zh: '冷邮件 × 2', en: '2 cold emails' }] },
        { heading: { zh: '审核清单', en: 'Review checklist' }, items: [{ zh: '确认客户案例和产品能力的公开证据', en: 'Verify public evidence for cases and capabilities' }, { zh: '确认收件人和发送渠道后再外发', en: 'Confirm recipients and channels before sending' }], tone: 'warning' },
      ],
      rawInputExcerpt: { zh: '产品资料 + 目标受众 + 活动目标', en: 'Product brief + audience + campaign goal' },
    },
  },
  {
    id: 'marketing-brand-shortfilm-remix',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'content',
    accent: ShowcaseAccent.Amber,
    title: { zh: '品牌短片复刻', en: 'Brand Shortfilm Remix' },
    subtitle: { zh: '参考一条片，做出自己的传播片', en: 'Remix a reference into your own film' },
    badge: { zh: '分镜、预览、成片可恢复', en: 'Storyboard to recoverable cut' },
    description: {
      zh: '上传参考片或参考图、产品资料和品牌字标，拆解镜头节奏与材质转场，生成原创分镜、关键帧提示词、视频片段和多平台宣传文案。',
      en: 'Upload a reference, product brief, and brand mark to extract shot rhythm and material transitions, then create an original storyboard, keyframe prompts, video takes, and channel-ready copy.',
    },
    skillId: FeaturedSkillId.BrandShortfilmRemix,
    scenarioPackageId: ScenarioPackageId.BrandShortfilmRemix,
    acceptsUpload: true,
    uploadAccept: '.mp4,.mov,.webm,.png,.jpg,.jpeg,.pdf,.docx,.md,.txt',
    uploadHint: { zh: '可上传一条参考片、参考图、产品资料和透明字标，先拆解后生成', en: 'Upload a reference film/image, product materials, and a transparent wordmark. Study first, generate second.' },
    customSlot: {
      label: { zh: '一句话创意、产品和传播目标', en: 'One-line concept, product, and campaign goal' },
      placeholder: { zh: '例如：参考这条短片的材质转场，为 Aster 做一支 30 秒品牌宣传片，突出本地上下文和可审阅交付物', en: 'e.g. Remix this film’s material transitions into a 30-second Aster brand film about local context and reviewable deliverables' },
      demoValue: { zh: '用参考片的材质接力和镜头节奏，为 Aster 制作一支 30 秒原创品牌短片，并生成 LinkedIn、X 和小红书文案', en: 'Use the reference film’s material handoffs and shot rhythm to create a 30-second original Aster film with LinkedIn, X, and Xiaohongshu copy' },
      multiline: true,
    },
    optionGroups: [],
    demoPrompt: {
      zh: `读取附件中的参考片、Aster 产品简介和品牌字标。
先拆解参考片的叙事节奏、镜头运动、主体动作、材质转场和片尾留白，再制作一支 30 秒原创 Aster 品牌短片：
1. 保留可借鉴的节奏与材质机制，但原创角色、产品镜头、品牌色、文字和卖点
2. 先交付可恢复的 brief、分镜、首尾帧状态和视频提示词，标出最难验证的镜头
3. 用户确认后再生成关键帧、视频片段和基础剪辑版，最后生成 LinkedIn、X 和小红书宣传文案
4. 不在视频模型中生成字标，片尾和尾帧海报使用正式 Aster 字标后期合成；外发内容只生成草稿。`,
      en: `Read the reference film, Aster product brief, and brand wordmark in the attachments.
First study the reference’s narrative rhythm, camera movement, subject actions, material transitions, and end-card breathing room, then create an original 30-second Aster brand film:
1. Reuse useful rhythm and material mechanisms, while making the character, product shots, palette, wording, and claims original
2. Deliver a recoverable brief, storyboard, first/last-frame states, and video prompts before generation, and mark the hardest validation shot
3. After approval, generate keyframes, video takes, and a clean cut, then write LinkedIn, X, and Xiaohongshu promotion drafts
4. Do not ask the video model to draw the wordmark. Composite the official Aster wordmark deterministically on the end card and poster, and create drafts only for external publishing.`,
    },
    customPromptTemplate: {
      zh: `请基于我上传的参考片/参考图、产品资料和品牌素材，制作品牌短片：{{input}}
先完成参考片拆解和原创创意 brief，再给出分镜、关键帧状态、视频提示词、声音与拼接要求。生成前列出模型、规格和预计费用，先验证最难镜头并等待审批。成片后再生成 LinkedIn、X、小红书或公众号宣传文案。品牌字样使用正式素材后期合成，外发内容只生成草稿。`,
      en: `Create a brand short film from my uploaded reference film/image, product materials, and brand assets: {{input}}
Start with a reference study and original creative brief, followed by a storyboard, keyframe states, video prompts, sound, and assembly notes. List the model, specs, and estimated cost before generation, validate the hardest shot first, and wait for approval. After the cut, create LinkedIn, X, Xiaohongshu, or WeChat promotion drafts. Composite the official wordmark in post and create drafts only for external publishing.`,
    },
    sampleFiles: [
      {
        name: 'brand-shortfilm-brief.md',
        mimeType: 'text/markdown',
        content: '# Brand shortfilm brief\n\nBrand: Aster\nObjective: show how a local AI workspace turns a rough request into a reviewable deliverable\nAudience: small product and consulting teams\nLength: 30 seconds\nDeliverables: storyboard, keyframes, clean preview, final video, tail poster, social copy\nApproval gates: brief, storyboard, clean preview\n\nUse the supplied reference film for rhythm and physical material handoffs only. Keep the product claims grounded in the brief.',
        previewLines: [
          { zh: '目标：把一句需求变成可审阅的交付物', en: 'Objective: turn one request into a reviewable deliverable' },
          { zh: '先审核 brief、分镜和低清预览，再做最终成片', en: 'Approve the brief, storyboard, and clean preview before the final cut' },
          { zh: '品牌字标在片尾和尾帧海报后期合成', en: 'Composite the wordmark on the end card and tail poster in post' },
        ],
      },
    ],
    preview: {
      kind: ShowcasePreviewKind.DocumentTransform,
      docTypeBadge: { zh: '品牌短片工作包', en: 'BRAND FILM KIT' },
      docTitle: { zh: 'Aster 品牌短片 · 可恢复制作单', en: 'Aster Brand Film · Recoverable Production Plan' },
      sections: [
        {
          heading: { zh: '先拆解，再原创', en: 'Study first, create original work' },
          items: [
            { zh: '提取参考片的节奏、接触物和材质变化机制', en: 'Extract rhythm, contact objects, and material-transition mechanisms' },
            { zh: '保留 Aster 的产品事实、字标和品牌安全边距', en: 'Keep Aster product facts, wordmark, and brand-safe margins' },
          ],
          tone: 'success',
        },
        {
          heading: { zh: '三道审核门', en: 'Three approval gates' },
          items: [
            { zh: 'brief → 分镜与关键帧 → 低清基础剪辑版', en: 'Brief → storyboard and keyframes → clean preview cut' },
            { zh: '每段记录 runId、媒体任务和可恢复位置', en: 'Track run ID, media task, and resume point for every take' },
          ],
        },
        {
          heading: { zh: '最终交付', en: 'Final deliverables' },
          items: [
            { zh: '视频、尾帧海报、字幕文件、分镜 Artifact 和平台文案草稿', en: 'Video, tail poster, captions, storyboard artifact, and channel copy drafts' },
            { zh: '外发动作只保留草稿，等待人工审批', en: 'External actions remain drafts until human approval' },
          ],
          tone: 'warning',
        },
      ],
      rawInputExcerpt: { zh: '参考片 + 产品资料 + 品牌字标 + 一句话传播目标', en: 'Reference film + product brief + wordmark + one-line campaign goal' },
    },
  },
  {
    id: 'marketing-reference-video-remix',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'content',
    accent: ShowcaseAccent.Violet,
    title: { zh: '参考视频创意改编', en: 'Reference Video Remix' },
    subtitle: { zh: '拆节奏，写新故事，先做分镜', en: 'Extract rhythm, write a new story' },
    badge: { zh: '先策划后生成', en: 'Plan before generation' },
    description: { zh: '上传一条你有权使用的参考视频，生成原创故事、分镜和可复制的分段视频提示词。', en: 'Upload a reference you are allowed to use and get an original story, storyboard, and self-contained shot prompts.' },
    skillId: FeaturedSkillId.ReferenceVideoRemix,
    scenarioPackageId: ScenarioPackageId.ReferenceVideoRemix,
    acceptsUpload: true,
    uploadAccept: '.mp4,.mov,.webm,.png,.jpg,.jpeg,.md,.txt',
    uploadHint: { zh: '上传参考片、截图、字幕或剧情梗概', en: 'Upload a reference film, screenshots, captions, or a story outline' },
    customSlot: { label: { zh: '想改编成什么新故事', en: 'What new story should it become?' }, placeholder: { zh: '例如：保留材质转场节奏，改成一家小店的开业故事', en: 'e.g. Keep the material-transition rhythm and turn it into a local shop opening story' }, demoValue: { zh: '把参考片的节奏改编成一个原创的门店开业故事，先交付分镜和分段提示词', en: 'Adapt the reference rhythm into an original shop-opening story and deliver the storyboard and shot prompts first' }, multiline: true },
    optionGroups: [],
    demoPrompt: { zh: '读取附件中的参考片或截图，拆解叙事节奏、镜头运动、声音和转场机制。写一个原创故事，交付完整剧本、人物与场景、分镜表、分段表和每段自足的视频提示词。先停在策划审批，不调用付费媒体生成。', en: 'Read the attached reference film or screenshots, extract its narrative rhythm, camera movement, sound, and transition mechanisms. Write an original story with a full script, characters and scenes, storyboard, segment plan, and self-contained prompts. Stop at planning approval before paid media generation.' },
    customPromptTemplate: { zh: '根据我上传的参考视频或截图，做原创创意改编：{{input}}\n请先交付参考片拆解、原创故事、分镜、分段提示词和制作检查单，不要直接生成或发布视频。', en: 'Create an original adaptation from my reference film or screenshots: {{input}}\nDeliver the reference study, original story, storyboard, segment prompts, and production checklist before any generation or publishing.' },
    preview: { kind: ShowcasePreviewKind.DocumentTransform, docTypeBadge: { zh: '创意改编工作单', en: 'ADAPTATION WORKSHEET' }, docTitle: { zh: '参考片 → 原创分镜', en: 'Reference → Original storyboard' }, sections: [{ heading: { zh: '先拆解', en: 'Study first' }, items: [{ zh: '时间码、节奏、运镜、材质、声音', en: 'Timecodes, rhythm, camera, materials, sound' }], tone: 'success' }, { heading: { zh: '再原创', en: 'Create original work' }, items: [{ zh: '新故事、角色、场景和卖点', en: 'New story, characters, scenes, and claims' }] }, { heading: { zh: '可执行交付', en: 'Executable delivery' }, items: [{ zh: '逐段自足提示词和首尾状态', en: 'Self-contained prompts and first/last states' }] }], rawInputExcerpt: { zh: '参考片 + 一句话创意', en: 'Reference film + one-line creative goal' } },
  },
  {
    id: 'marketing-local-shop-video',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'content',
    accent: ShowcaseAccent.Rose,
    title: { zh: '本地门店视频获客', en: 'Local Shop Video Campaigns' },
    subtitle: { zh: '手机拍素材，复刻成到店短片', en: 'Turn phone footage into store visits' },
    badge: { zh: '手机可调度', en: 'Mobile dispatch' },
    description: { zh: '用门头、招牌产品和制作过程做三版门店短片，保留真实价格、地址和营业时间，面向附近顾客给出明确到店动作。', en: 'Turn storefront, product, and process footage into three shop videos with verified prices, location, hours, and a clear local CTA.' },
    skillId: FeaturedSkillId.LocalShopVideoCampaign,
    scenarioPackageId: ScenarioPackageId.LocalShopVideoCampaign,
    acceptsUpload: true,
    uploadAccept: '.mp4,.mov,.webm,.png,.jpg,.jpeg,.pdf,.docx,.md,.txt,.csv',
    uploadHint: { zh: '上传门头、环境、招牌产品、制作过程和门店资料', en: 'Upload storefront, environment, hero product, process footage, and shop facts' },
    customSlot: { label: { zh: '门店类型和到店目标', en: 'Shop type and visit goal' }, placeholder: { zh: '例如：县城烘焙店，推广周末现烤蛋挞，带顾客到店自提', en: 'e.g. A county-town bakery promoting weekend fresh egg tarts for in-store pickup' }, demoValue: { zh: '为一家三四线城市烘焙店做三条 15 秒竖版宣传片，分别突出产品、制作过程和到店路线', en: 'Create three 15-second vertical promos for a bakery in a smaller city, focused on the product, process, and route to the shop' }, multiline: true },
    optionGroups: [],
    demoPrompt: { zh: '读取门店素材和资料，先核对店名、地址、价格、营业时间和活动期限。参考可用的短片节奏，生成产品钩子、过程钩子和顾客结果钩子三版分镜与低清预览。通过审批后再做最终视频、封面、字幕和本地平台文案，所有外发只生成草稿。', en: 'Read the shop footage and facts, then verify the name, address, prices, hours, and offer dates. Use the reference rhythm to create product-hook, process-hook, and customer-result storyboards and preview cuts. After approval, render the final videos, covers, captions, and local channel copy as drafts only.' },
    customPromptTemplate: { zh: '用我上传的门店素材制作本地获客短片：{{input}}\n保留真实店铺信息，先交付三种钩子、分镜、补拍清单和低清预览，再等待审批。', en: 'Create local acquisition videos from my shop materials: {{input}}\nKeep shop facts accurate, deliver three hook directions, storyboards, a pickup list, and preview cuts before waiting for approval.' },
    preview: { kind: ShowcasePreviewKind.DocumentTransform, docTypeBadge: { zh: '门店短片工作包', en: 'LOCAL SHOP KIT' }, docTitle: { zh: '三种钩子 · 三版预览', en: 'Three hooks · Three previews' }, sections: [{ heading: { zh: '真实门店事实', en: 'Verified shop facts' }, items: [{ zh: '店名、地址、价格、营业时间', en: 'Name, location, prices, hours' }], tone: 'success' }, { heading: { zh: '三种到店理由', en: 'Three reasons to visit' }, items: [{ zh: '产品、过程、结果', en: 'Product, process, result' }] }, { heading: { zh: '手机审批', en: 'Mobile approval' }, items: [{ zh: '预览、选版本、下载和定时草稿', en: 'Preview, choose, download, schedule drafts' }] }], rawInputExcerpt: { zh: '手机素材 + 门店资料 + 到店目标', en: 'Phone footage + shop facts + visit goal' } },
  },
  {
    id: 'marketing-opc-video-sales',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'content',
    accent: ShowcaseAccent.Blue,
    title: { zh: 'OPC 视频销售包', en: 'OPC Video Sales Kit' },
    subtitle: { zh: '把一个人的能力做成成交短片', en: 'Turn one person’s expertise into sales' },
    badge: { zh: '多平台一套素材', en: 'One kit, three formats' },
    description: { zh: '把产品录屏、创始人口播和真实工作过程复刻成竖版、方形和横版销售视频，适合个体创业者和小型服务团队。', en: 'Turn demos, founder voice, and real work footage into vertical, square, and landscape sales videos for one-person companies and small teams.' },
    skillId: FeaturedSkillId.OpcVideoSalesKit,
    scenarioPackageId: ScenarioPackageId.OpcVideoSalesKit,
    acceptsUpload: true,
    uploadAccept: '.mp4,.mov,.webm,.png,.jpg,.jpeg,.pdf,.docx,.md,.txt',
    uploadHint: { zh: '上传产品资料、录屏、口播和真实案例', en: 'Upload offer materials, screen recordings, founder voice, and proof' },
    customSlot: { label: { zh: '产品、客户和 CTA', en: 'Offer, customer, and CTA' }, placeholder: { zh: '例如：帮我把 AI 咨询服务做成 30 秒短片，CTA 是预约一次诊断', en: 'e.g. Turn my AI consulting service into a 30-second video with a book-a-diagnosis CTA' }, demoValue: { zh: '把我的一个人 AI 咨询服务做成 30 秒销售短片，突出真实工作过程和预约入口', en: 'Create a 30-second sales video for my solo AI consulting service, showing real work and a booking CTA' }, multiline: true },
    optionGroups: [],
    demoPrompt: { zh: '读取产品资料、录屏、口播和案例，提炼一个主张和三条证据。参考视频只借鉴节奏，先做低清竖版预览，审批后输出 9:16、1:1、16:9 三个版本、字幕、封面和销售文案草稿。不要编造客户、收入或转化数据。', en: 'Read the offer materials, screen recordings, founder voice, and proof. Extract one claim and three evidence points. Borrow only the reference rhythm, create a low-resolution vertical preview, then after approval render 9:16, 1:1, and 16:9 versions with captions, cover, and sales copy drafts. Do not invent customers, revenue, or conversion data.' },
    customPromptTemplate: { zh: '把我的 OPC 产品或服务做成可复刻销售短片：{{input}}\n先核对证据和销售 brief，再生成低清预览，审批后输出多平台版本和文案草稿。', en: 'Turn my OPC offer into a repeatable sales video: {{input}}\nAudit the proof and sales brief first, create a preview, then render platform variants and copy drafts after approval.' },
    preview: { kind: ShowcasePreviewKind.DocumentTransform, docTypeBadge: { zh: 'OPC 销售工作包', en: 'OPC SALES KIT' }, docTitle: { zh: '一个主张 · 三条证据 · 三种比例', en: 'One claim · Three proofs · Three formats' }, sections: [{ heading: { zh: '可信主张', en: 'Credible claim' }, items: [{ zh: '产品演示和工作过程优先', en: 'Show the product and real work first' }], tone: 'success' }, { heading: { zh: '多平台交付', en: 'Platform delivery' }, items: [{ zh: '竖版、方形、横版', en: 'Vertical, square, landscape' }] }, { heading: { zh: '销售草稿', en: 'Sales drafts' }, items: [{ zh: 'CTA、封面、字幕和跟进草稿', en: 'CTA, cover, captions, and follow-up drafts' }] }], rawInputExcerpt: { zh: '产品资料 + 录屏 + 口播 + CTA', en: 'Offer materials + demos + founder voice + CTA' } },
  },
  {
    id: 'marketing-video-remix-batch',
    categoryId: HomeShowcaseCategoryId.Marketing,
    filterTag: 'content',
    accent: ShowcaseAccent.Emerald,
    title: { zh: '视频复刻批量变体', en: 'Video Remix Batch' },
    subtitle: { zh: '一个模板，多个门店和城市版本', en: 'One template, many local variants' },
    badge: { zh: '校准后分波生成', en: 'Calibrate, then batch' },
    description: { zh: '把一条已审批的参考模板变成不同门店、城市、产品和开场钩子的可恢复批次，先做校准版再分波生成。', en: 'Turn one approved template into recoverable variants for different shops, cities, products, and hooks.' },
    skillId: FeaturedSkillId.VideoRemixBatch,
    scenarioPackageId: ScenarioPackageId.VideoRemixBatch,
    acceptsUpload: true,
    uploadAccept: '.json,.md,.pdf,.csv,.xlsx,.png,.jpg,.svg',
    uploadHint: { zh: '上传已审批模板、变体表和品牌文字素材', en: 'Upload the approved template, variant table, and brand text assets' },
    customSlot: { label: { zh: '批次范围和版本差异', en: 'Batch scope and variant changes' }, placeholder: { zh: '例如：同一条开业短片，做 5 家门店和 3 个城市版本', en: 'e.g. Make one opening film for 5 shops in 3 cities' }, demoValue: { zh: '用已审批的门店短片模板，生成 5 家门店的城市、地址和产品变体', en: 'Use the approved shop-film template to create city, address, and product variants for 5 shops' }, multiline: true },
    optionGroups: [],
    demoPrompt: { zh: '读取已审批模板、变体矩阵和品牌文字素材，先核对版本数、媒体调用数、提示词差异和费用。生成一条校准版并在手机审批后分波生成其余版本。每个版本保留任务 ID、输入哈希、费用和终态，失败只重试失败版本。', en: 'Read the approved template, variant matrix, and brand text assets. Check variant count, media calls, prompt differences, and cost. Generate one calibration variant, wait for mobile approval, then generate the remaining waves. Track task IDs, input hashes, cost, and terminal state for every variant.' },
    customPromptTemplate: { zh: '从我上传的已审批模板生成视频变体：{{input}}\n先做批次核对和校准版，手机审批后再分波生成，外发只生成草稿。', en: 'Create video variants from my approved template: {{input}}\nCheck the batch and create a calibration version first, then generate waves after mobile approval. Create drafts only for external publishing.' },
    preview: { kind: ShowcasePreviewKind.DocumentTransform, docTypeBadge: { zh: '批量变体工作包', en: 'BATCH VARIANT KIT' }, docTitle: { zh: '校准版 → 分波 → 交付报告', en: 'Calibration → Waves → Delivery report' }, sections: [{ heading: { zh: '一份模板', en: 'One template' }, items: [{ zh: '镜头逻辑、品牌规则和音频结构锁定', en: 'Lock shot logic, brand rules, and audio structure' }], tone: 'success' }, { heading: { zh: '有限变体', en: 'Bounded variants' }, items: [{ zh: '按门店、城市、产品或钩子变化', en: 'Vary shop, city, product, or hook' }] }, { heading: { zh: '可恢复批次', en: 'Recoverable batch' }, items: [{ zh: '手机审批、暂停、重试和下载', en: 'Approve, pause, retry, and download on mobile' }] }], rawInputExcerpt: { zh: '模板 + 变体表 + 品牌素材', en: 'Template + variant table + brand assets' } },
  },
];
