import { FeaturedSkillId } from '../skills/constants';
import {
  ScenarioApprovalPolicy,
  ScenarioExecutionMode,
  ScenarioInputKind,
  ScenarioOutputKind,
  type ScenarioPackage,
  ScenarioPackageId,
  ScenarioPermission,
  ScenarioStepKind,
} from './constants';
import { ScenarioKnowledgeBaseTemplateId } from './knowledge';

const BRAND_SHORTFILM_PACKAGE: ScenarioPackage = {
  schemaVersion: 1,
  id: ScenarioPackageId.BrandShortfilmRemix,
  skillId: FeaturedSkillId.BrandShortfilmRemix,
  name: { zh: '品牌短片复刻', en: 'Brand shortfilm remix' },
  description: {
    zh: '从参考片拆解到可恢复成片，并生成平台宣传草稿。',
    en: 'Turn a reference film into a recoverable cut and channel promotion drafts.',
  },
  triggers: ['参考这条短片', '复刻材质转场', '做一支品牌宣传片', 'remix this film'],
  inputs: [
    { id: 'reference-media', kind: ScenarioInputKind.Media, label: { zh: '参考片或参考图', en: 'Reference film or image' }, required: true, accepts: ['video/*', 'image/*'] },
    { id: 'product-brief', kind: ScenarioInputKind.File, label: { zh: '产品资料', en: 'Product brief' }, required: true, accepts: ['.pdf', '.docx', '.md', '.txt'] },
    { id: 'brand-assets', kind: ScenarioInputKind.File, label: { zh: '品牌素材和正式字标', en: 'Brand assets and official wordmark' }, required: false, accepts: ['image/*', '.svg'] },
    { id: 'creative-goal', kind: ScenarioInputKind.Text, label: { zh: '一句话传播目标', en: 'One-line campaign goal' }, required: true },
  ],
  steps: [
    { id: 'reference-study', kind: ScenarioStepKind.Research, label: { zh: '拆解参考片', en: 'Study the reference' }, produces: ['referenceStudy'] },
    { id: 'brief-and-storyboard', kind: ScenarioStepKind.Transform, label: { zh: '生成原创 brief 和分镜', en: 'Create the original brief and storyboard' }, produces: ['brief', 'storyboard'], dependsOn: ['reference-study'] },
    { id: 'brief-approval', kind: ScenarioStepKind.Review, label: { zh: '审核 brief 和分镜', en: 'Review the brief and storyboard' }, produces: ['briefApproval'], dependsOn: ['brief-and-storyboard'], requiresApproval: true },
    { id: 'keyframes-and-prompts', kind: ScenarioStepKind.Generate, label: { zh: '准备关键帧和视频提示词', en: 'Prepare keyframes and video prompts' }, produces: ['keyframes', 'videoPrompts'], dependsOn: ['brief-approval'] },
    { id: 'hardest-shot', kind: ScenarioStepKind.Generate, label: { zh: '验证最难镜头', en: 'Validate the hardest shot' }, produces: ['validationShot'], dependsOn: ['keyframes-and-prompts'] },
    { id: 'preview-cut', kind: ScenarioStepKind.Generate, label: { zh: '生成低清基础剪辑版', en: 'Generate the clean preview cut' }, produces: ['previewCut'], dependsOn: ['hardest-shot'] },
    { id: 'preview-approval', kind: ScenarioStepKind.Review, label: { zh: '审核低清预览', en: 'Review the clean preview' }, produces: ['previewApproval'], dependsOn: ['preview-cut'], requiresApproval: true },
    { id: 'final-render', kind: ScenarioStepKind.Generate, label: { zh: '渲染最终成片', en: 'Render the final film' }, produces: ['finalVideo', 'tailPoster', 'captions'], dependsOn: ['preview-approval'] },
    { id: 'promotion-drafts', kind: ScenarioStepKind.Deliver, label: { zh: '生成平台宣传草稿', en: 'Write promotion drafts' }, produces: ['socialCopy'], dependsOn: ['final-render'] },
  ],
  outputs: [
    { id: 'storyboard', kind: ScenarioOutputKind.Artifact, label: { zh: '分镜与制作计划', en: 'Storyboard and production plan' }, required: true },
    { id: 'finalVideo', kind: ScenarioOutputKind.Media, label: { zh: '最终视频', en: 'Final video' }, required: true },
    { id: 'tailPoster', kind: ScenarioOutputKind.Media, label: { zh: '尾帧海报', en: 'Tail poster' }, required: true },
    { id: 'socialCopy', kind: ScenarioOutputKind.Draft, label: { zh: '平台宣传文案草稿', en: 'Channel promotion drafts' }, required: true },
  ],
  permissions: [ScenarioPermission.ReadWorkspace, ScenarioPermission.GenerateMedia, ScenarioPermission.WriteArtifacts, ScenarioPermission.CreateDrafts],
  budget: { maxMediaTasks: 12, maxVideoSeconds: 30, maxExternalDrafts: 8, requiresCostApproval: true },
  approvalBeforeStepIds: ['brief-approval', 'preview-approval'],
  resumeFrom: 'reference-study',
  execution: { mode: ScenarioExecutionMode.OneShot, approvalPolicy: ScenarioApprovalPolicy.BeforeExternalAction },
};

const MARKETING_GROWTH_PACKAGE: ScenarioPackage = {
  schemaVersion: 1,
  id: ScenarioPackageId.MarketingGrowth,
  skillId: FeaturedSkillId.MarketingGrowth,
  name: { zh: '营销与获客', en: 'Marketing and growth' },
  description: {
    zh: '从公开证据到线索排序和首轮触达草稿。',
    en: 'Turn public evidence into ranked leads and first-touch drafts.',
  },
  triggers: ['帮我找海外客户', '做竞品情报', '生成获客内容', 'find overseas prospects'],
  inputs: [
    { id: 'product-materials', kind: ScenarioInputKind.File, label: { zh: '产品资料和 ICP', en: 'Product materials and ICP' }, required: true, accepts: ['.pdf', '.docx', '.md', '.txt'] },
    { id: 'target-market', kind: ScenarioInputKind.Text, label: { zh: '目标市场和客户条件', en: 'Target market and customer criteria' }, required: true },
    { id: 'output-channels', kind: ScenarioInputKind.Text, label: { zh: '首轮渠道', en: 'First-touch channels' }, required: false },
  ],
  steps: [
    { id: 'research-accounts', kind: ScenarioStepKind.Research, label: { zh: '搜索公司和购买信号', en: 'Find accounts and buying signals' }, produces: ['accountCandidates'] },
    { id: 'verify-and-deduplicate', kind: ScenarioStepKind.Research, label: { zh: '验证来源并去重', en: 'Verify sources and deduplicate' }, produces: ['evidencePack'], dependsOn: ['research-accounts'] },
    { id: 'rank-leads', kind: ScenarioStepKind.Transform, label: { zh: '评分和排序线索', en: 'Score and rank leads' }, produces: ['leadTable'], dependsOn: ['verify-and-deduplicate'] },
    { id: 'write-drafts', kind: ScenarioStepKind.Deliver, label: { zh: '生成首轮触达草稿', en: 'Write first-touch drafts' }, produces: ['outreachDrafts', 'followUpQueue'], dependsOn: ['rank-leads'], requiresApproval: true },
  ],
  outputs: [
    { id: 'leadTable', kind: ScenarioOutputKind.Table, label: { zh: '线索表', en: 'Lead table' }, required: true },
    { id: 'evidencePack', kind: ScenarioOutputKind.Artifact, label: { zh: '来源和证据包', en: 'Sources and evidence pack' }, required: true },
    { id: 'outreachDrafts', kind: ScenarioOutputKind.Draft, label: { zh: '触达草稿', en: 'Outreach drafts' }, required: true },
    { id: 'followUpQueue', kind: ScenarioOutputKind.Table, label: { zh: '跟进队列', en: 'Follow-up queue' }, required: false },
  ],
  permissions: [ScenarioPermission.ReadWorkspace, ScenarioPermission.WebSearch, ScenarioPermission.WriteArtifacts, ScenarioPermission.CreateDrafts],
  budget: { maxExternalDrafts: 20, requiresCostApproval: false },
  approvalBeforeStepIds: ['write-drafts'],
  resumeFrom: 'research-accounts',
  execution: {
    mode: ScenarioExecutionMode.Resident,
    botPresetId: 'marketing-campaign-planner',
    knowledgeBaseTemplateId: ScenarioKnowledgeBaseTemplateId.OverseasGrowthKit,
    approvalPolicy: ScenarioApprovalPolicy.DraftOnly,
  },
};

const REFERENCE_VIDEO_REMIX_PACKAGE: ScenarioPackage = {
  schemaVersion: 1,
  id: ScenarioPackageId.ReferenceVideoRemix,
  skillId: FeaturedSkillId.ReferenceVideoRemix,
  name: { zh: '参考视频创意改编', en: 'Reference video remix' },
  description: { zh: '从参考片生成原创故事、分镜和分段提示词。', en: 'Adapt a reference into an original story, storyboard, and shot prompts.' },
  triggers: ['参考这条视频写一个新故事', '做同款叙事', '拆解短视频分镜'],
  inputs: [{ id: 'reference-media', kind: ScenarioInputKind.Media, label: { zh: '参考视频或截图', en: 'Reference video or screenshots' }, required: true, accepts: ['video/*', 'image/*'] }, { id: 'creative-goal', kind: ScenarioInputKind.Text, label: { zh: '原创目标', en: 'Original creative goal' }, required: true }],
  steps: [
    { id: 'reference-study', kind: ScenarioStepKind.Research, label: { zh: '拆解参考片', en: 'Study the reference' }, produces: ['referenceStudy'] },
    { id: 'story-and-storyboard', kind: ScenarioStepKind.Transform, label: { zh: '生成原创故事和分镜', en: 'Create the original story and storyboard' }, produces: ['story', 'storyboard'], dependsOn: ['reference-study'], requiresApproval: true },
    { id: 'segment-prompts', kind: ScenarioStepKind.Deliver, label: { zh: '整理分段提示词', en: 'Prepare shot prompts' }, produces: ['segmentPrompts'], dependsOn: ['story-and-storyboard'] },
  ],
  outputs: [{ id: 'storyboard', kind: ScenarioOutputKind.Artifact, label: { zh: '原创分镜', en: 'Original storyboard' }, required: true }, { id: 'segmentPrompts', kind: ScenarioOutputKind.Artifact, label: { zh: '分段视频提示词', en: 'Shot prompts' }, required: true }],
  permissions: [ScenarioPermission.ReadWorkspace, ScenarioPermission.WriteArtifacts],
  budget: { requiresCostApproval: false },
  approvalBeforeStepIds: ['story-and-storyboard'],
  resumeFrom: 'reference-study',
  execution: { mode: ScenarioExecutionMode.OneShot, approvalPolicy: ScenarioApprovalPolicy.DraftOnly },
};

const LOCAL_SHOP_VIDEO_PACKAGE: ScenarioPackage = {
  schemaVersion: 1,
  id: ScenarioPackageId.LocalShopVideoCampaign,
  skillId: FeaturedSkillId.LocalShopVideoCampaign,
  name: { zh: '本地门店视频获客', en: 'Local shop video campaigns' },
  description: { zh: '把手机素材变成面向附近顾客的门店宣传短片。', en: 'Turn phone footage into local customer acquisition videos.' },
  triggers: ['帮我的店做宣传视频', '做门店短片', '吸引附近顾客到店'],
  inputs: [{ id: 'shop-materials', kind: ScenarioInputKind.Media, label: { zh: '门店照片和视频', en: 'Shop photos and videos' }, required: true, accepts: ['video/*', 'image/*'] }, { id: 'shop-facts', kind: ScenarioInputKind.File, label: { zh: '门店资料、价格和营业时间', en: 'Shop facts, prices, and hours' }, required: true, accepts: ['.pdf', '.docx', '.md', '.txt', '.csv'] }, { id: 'campaign-goal', kind: ScenarioInputKind.Text, label: { zh: '到店目标', en: 'Store visit goal' }, required: true }],
  steps: [
    { id: 'shop-fact-check', kind: ScenarioStepKind.Research, label: { zh: '核对门店事实', en: 'Verify shop facts' }, produces: ['shopFacts'] },
    { id: 'storyboard-and-shot-list', kind: ScenarioStepKind.Transform, label: { zh: '生成分镜和补拍清单', en: 'Create storyboard and pickup list' }, produces: ['storyboard', 'pickupList'], dependsOn: ['shop-fact-check'], requiresApproval: true },
    { id: 'preview-cut', kind: ScenarioStepKind.Generate, label: { zh: '生成低清预览', en: 'Generate preview cuts' }, produces: ['previewCuts'], dependsOn: ['storyboard-and-shot-list'] },
    { id: 'final-shop-video', kind: ScenarioStepKind.Generate, label: { zh: '生成最终门店视频', en: 'Render final shop videos' }, produces: ['videos', 'covers', 'captions'], dependsOn: ['preview-cut'], requiresApproval: true },
    { id: 'local-copy', kind: ScenarioStepKind.Deliver, label: { zh: '生成平台文案', en: 'Write local promotion copy' }, produces: ['socialCopy'], dependsOn: ['final-shop-video'] },
  ],
  outputs: [{ id: 'videos', kind: ScenarioOutputKind.Media, label: { zh: '门店宣传视频', en: 'Shop promo videos' }, required: true }, { id: 'covers', kind: ScenarioOutputKind.Media, label: { zh: '视频封面', en: 'Video covers' }, required: true }, { id: 'socialCopy', kind: ScenarioOutputKind.Draft, label: { zh: '本地平台文案草稿', en: 'Local promotion copy drafts' }, required: true }],
  permissions: [ScenarioPermission.ReadWorkspace, ScenarioPermission.GenerateMedia, ScenarioPermission.WriteArtifacts, ScenarioPermission.CreateDrafts],
  budget: { maxMediaTasks: 8, maxVideoSeconds: 30, maxExternalDrafts: 6, requiresCostApproval: true },
  approvalBeforeStepIds: ['storyboard-and-shot-list', 'final-shop-video'],
  resumeFrom: 'shop-fact-check',
  execution: { mode: ScenarioExecutionMode.Resident, botPresetId: 'marketing-campaign-planner', knowledgeBaseTemplateId: ScenarioKnowledgeBaseTemplateId.LocalShopKit, approvalPolicy: ScenarioApprovalPolicy.DraftOnly },
};

const OPC_VIDEO_PACKAGE: ScenarioPackage = {
  schemaVersion: 1,
  id: ScenarioPackageId.OpcVideoSalesKit,
  skillId: FeaturedSkillId.OpcVideoSalesKit,
  name: { zh: 'OPC 视频销售包', en: 'OPC video sales kit' },
  description: { zh: '把 OPC 的产品、服务和证据做成可复用销售短片。', en: 'Turn an OPC offer and proof into reusable sales videos.' },
  triggers: ['帮我做产品销售视频', '把我的服务做成短片', '做 OPC 宣传片'],
  inputs: [{ id: 'offer-materials', kind: ScenarioInputKind.File, label: { zh: '产品资料和真实案例', en: 'Offer materials and proof' }, required: true, accepts: ['.pdf', '.docx', '.md', '.txt'] }, { id: 'demo-media', kind: ScenarioInputKind.Media, label: { zh: '录屏、口播和工作过程', en: 'Screen recordings and work footage' }, required: true, accepts: ['video/*', 'audio/*', 'image/*'] }, { id: 'sales-goal', kind: ScenarioInputKind.Text, label: { zh: '销售目标和 CTA', en: 'Sales goal and CTA' }, required: true }],
  steps: [{ id: 'proof-audit', kind: ScenarioStepKind.Research, label: { zh: '核对产品证据', en: 'Audit product proof' }, produces: ['proofPack'] }, { id: 'sales-brief', kind: ScenarioStepKind.Transform, label: { zh: '生成销售 brief', en: 'Create sales brief' }, produces: ['salesBrief'], dependsOn: ['proof-audit'], requiresApproval: true }, { id: 'vertical-preview', kind: ScenarioStepKind.Generate, label: { zh: '生成竖版预览', en: 'Generate vertical preview' }, produces: ['verticalPreview'], dependsOn: ['sales-brief'] }, { id: 'format-variants', kind: ScenarioStepKind.Generate, label: { zh: '生成多平台版本', en: 'Render platform variants' }, produces: ['verticalVideo', 'squareVideo', 'landscapeVideo', 'captions'], dependsOn: ['vertical-preview'], requiresApproval: true }, { id: 'sales-copy', kind: ScenarioStepKind.Deliver, label: { zh: '生成销售文案草稿', en: 'Write sales copy drafts' }, produces: ['salesCopy'], dependsOn: ['format-variants'] }],
  outputs: [{ id: 'verticalVideo', kind: ScenarioOutputKind.Media, label: { zh: '竖版销售短片', en: 'Vertical sales video' }, required: true }, { id: 'landscapeVideo', kind: ScenarioOutputKind.Media, label: { zh: '横版介绍视频', en: 'Landscape intro video' }, required: false }, { id: 'salesCopy', kind: ScenarioOutputKind.Draft, label: { zh: '销售文案草稿', en: 'Sales copy drafts' }, required: true }],
  permissions: [ScenarioPermission.ReadWorkspace, ScenarioPermission.GenerateMedia, ScenarioPermission.WriteArtifacts, ScenarioPermission.CreateDrafts],
  budget: { maxMediaTasks: 8, maxVideoSeconds: 45, maxExternalDrafts: 8, requiresCostApproval: true },
  approvalBeforeStepIds: ['sales-brief', 'format-variants'],
  resumeFrom: 'proof-audit',
  execution: { mode: ScenarioExecutionMode.Resident, botPresetId: 'solo-business-planner', knowledgeBaseTemplateId: ScenarioKnowledgeBaseTemplateId.OpcOfferKit, approvalPolicy: ScenarioApprovalPolicy.DraftOnly },
};

const VIDEO_REMIX_BATCH_PACKAGE: ScenarioPackage = {
  schemaVersion: 1,
  id: ScenarioPackageId.VideoRemixBatch,
  skillId: FeaturedSkillId.VideoRemixBatch,
  name: { zh: '视频复刻批量变体', en: 'Video remix batch' },
  description: { zh: '从已审批模板生成有边界、可恢复的视频变体。', en: 'Produce bounded, recoverable variants from an approved video template.' },
  triggers: ['批量做同款视频', '给不同门店做变体', '做多个城市版本'],
  inputs: [{ id: 'approved-template', kind: ScenarioInputKind.File, label: { zh: '已审批模板', en: 'Approved template' }, required: true, accepts: ['.json', '.md', '.pdf'] }, { id: 'variant-table', kind: ScenarioInputKind.File, label: { zh: '变体矩阵', en: 'Variant matrix' }, required: true, accepts: ['.csv', '.xlsx', '.md'] }, { id: 'brand-assets', kind: ScenarioInputKind.File, label: { zh: '品牌和文字素材', en: 'Brand and text assets' }, required: true, accepts: ['image/*', '.svg', '.json'] }],
  steps: [{ id: 'matrix-check', kind: ScenarioStepKind.Research, label: { zh: '核对变体矩阵', en: 'Check the variant matrix' }, produces: ['variantManifest'] }, { id: 'calibration', kind: ScenarioStepKind.Generate, label: { zh: '生成校准版', en: 'Generate calibration variant' }, produces: ['calibrationVideo'], dependsOn: ['matrix-check'], requiresApproval: true }, { id: 'batch-waves', kind: ScenarioStepKind.Generate, label: { zh: '分波生成变体', en: 'Generate variant waves' }, produces: ['variantVideos'], dependsOn: ['calibration'] }, { id: 'batch-delivery', kind: ScenarioStepKind.Deliver, label: { zh: '整理批次交付', en: 'Package batch delivery' }, produces: ['batchReport', 'socialCopy'], dependsOn: ['batch-waves'] }],
  outputs: [{ id: 'variantVideos', kind: ScenarioOutputKind.Media, label: { zh: '视频变体批次', en: 'Video variant batch' }, required: true }, { id: 'batchReport', kind: ScenarioOutputKind.Artifact, label: { zh: '批次报告', en: 'Batch report' }, required: true }],
  permissions: [ScenarioPermission.ReadWorkspace, ScenarioPermission.GenerateMedia, ScenarioPermission.WriteArtifacts, ScenarioPermission.CreateDrafts],
  budget: { maxMediaTasks: 20, maxVideoSeconds: 30, maxExternalDrafts: 20, requiresCostApproval: true },
  approvalBeforeStepIds: ['calibration'],
  resumeFrom: 'matrix-check',
  execution: { mode: ScenarioExecutionMode.OneShot, approvalPolicy: ScenarioApprovalPolicy.DraftOnly },
};

export const SCENARIO_PACKAGES: Record<ScenarioPackageId, ScenarioPackage> = {
  [ScenarioPackageId.BrandShortfilmRemix]: BRAND_SHORTFILM_PACKAGE,
  [ScenarioPackageId.MarketingGrowth]: MARKETING_GROWTH_PACKAGE,
  [ScenarioPackageId.ReferenceVideoRemix]: REFERENCE_VIDEO_REMIX_PACKAGE,
  [ScenarioPackageId.LocalShopVideoCampaign]: LOCAL_SHOP_VIDEO_PACKAGE,
  [ScenarioPackageId.OpcVideoSalesKit]: OPC_VIDEO_PACKAGE,
  [ScenarioPackageId.VideoRemixBatch]: VIDEO_REMIX_BATCH_PACKAGE,
};

export function getScenarioPackage(id: string | null | undefined): ScenarioPackage | undefined {
  if (!id || !Object.prototype.hasOwnProperty.call(SCENARIO_PACKAGES, id)) return undefined;
  return SCENARIO_PACKAGES[id as ScenarioPackageId];
}
