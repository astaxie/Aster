import { ScenarioKnowledgeBaseRefreshPolicy } from './runtime';

export const ScenarioKnowledgeBaseTemplateId = {
  OverseasGrowthKit: 'overseas-growth-kit',
  LocalShopKit: 'local-shop-kit',
  OpcOfferKit: 'opc-offer-kit',
} as const;
export type ScenarioKnowledgeBaseTemplateId = typeof ScenarioKnowledgeBaseTemplateId[keyof typeof ScenarioKnowledgeBaseTemplateId];

export interface ScenarioKnowledgeBaseTemplate {
  id: ScenarioKnowledgeBaseTemplateId;
  name: { zh: string; en: string };
  purpose: { zh: string; en: string };
  refreshPolicy: ScenarioKnowledgeBaseRefreshPolicy;
  citationsRequired: boolean;
}

export const SCENARIO_KNOWLEDGE_BASE_TEMPLATES: Record<ScenarioKnowledgeBaseTemplateId, ScenarioKnowledgeBaseTemplate> = {
  [ScenarioKnowledgeBaseTemplateId.OverseasGrowthKit]: {
    id: ScenarioKnowledgeBaseTemplateId.OverseasGrowthKit,
    name: { zh: '出海增长资料库', en: 'Overseas growth kit' },
    purpose: { zh: '保存目标市场、客户画像、公开证据和首轮触达规则。', en: 'Keep target markets, buyer profiles, public evidence, and first-touch rules.' },
    refreshPolicy: ScenarioKnowledgeBaseRefreshPolicy.OnRun,
    citationsRequired: true,
  },
  [ScenarioKnowledgeBaseTemplateId.LocalShopKit]: {
    id: ScenarioKnowledgeBaseTemplateId.LocalShopKit,
    name: { zh: '本地门店资料库', en: 'Local shop kit' },
    purpose: { zh: '保存店铺事实、价格、地址、营业时间、素材授权和活动规则。', en: 'Keep shop facts, prices, location, hours, asset permissions, and offer rules.' },
    refreshPolicy: ScenarioKnowledgeBaseRefreshPolicy.Manual,
    citationsRequired: false,
  },
  [ScenarioKnowledgeBaseTemplateId.OpcOfferKit]: {
    id: ScenarioKnowledgeBaseTemplateId.OpcOfferKit,
    name: { zh: 'OPC 产品资料库', en: 'OPC offer kit' },
    purpose: { zh: '保存一个人的产品主张、证据、案例授权、口播语气和 CTA。', en: 'Keep a solo operator’s offer, proof, case permissions, voice, and CTA.' },
    refreshPolicy: ScenarioKnowledgeBaseRefreshPolicy.Manual,
    citationsRequired: false,
  },
};
