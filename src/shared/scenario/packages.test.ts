import { describe, expect, test } from 'vitest';

import { FeaturedSkillId } from '../skills/constants';
import {
  ScenarioApprovalPolicy,
  ScenarioExecutionMode,
  ScenarioStepKind,
} from './constants';
import { SCENARIO_KNOWLEDGE_BASE_TEMPLATES } from './knowledge';
import { getScenarioPackage, SCENARIO_PACKAGES } from './packages';

describe('featured scenario packages', () => {
  test('keeps every package executable from a declared resume point', () => {
    for (const scenario of Object.values(SCENARIO_PACKAGES)) {
      const stepIds = new Set(scenario.steps.map(step => step.id));
      expect(Object.values(FeaturedSkillId)).toContain(scenario.skillId);
      expect(Object.values(ScenarioExecutionMode)).toContain(scenario.execution.mode);
      expect(Object.values(ScenarioApprovalPolicy)).toContain(scenario.execution.approvalPolicy);
      expect(stepIds.has(scenario.resumeFrom)).toBe(true);
      expect(scenario.inputs.length).toBeGreaterThan(0);
      expect(scenario.outputs.length).toBeGreaterThan(0);
      for (const approvalStepId of scenario.approvalBeforeStepIds) {
        expect(stepIds.has(approvalStepId)).toBe(true);
      }
      for (const step of scenario.steps) {
        for (const dependency of step.dependsOn ?? []) {
          expect(stepIds.has(dependency)).toBe(true);
        }
      }
      for (const approvalStepId of scenario.approvalBeforeStepIds) {
        expect(scenario.steps.find(step => step.id === approvalStepId)?.requiresApproval).toBe(true);
      }
      if (scenario.steps.some(step => step.kind === ScenarioStepKind.Generate)) {
        expect(scenario.budget.maxMediaTasks).toBeGreaterThan(0);
      }
      if (scenario.execution.knowledgeBaseTemplateId) {
        expect(SCENARIO_KNOWLEDGE_BASE_TEMPLATES[scenario.execution.knowledgeBaseTemplateId as keyof typeof SCENARIO_KNOWLEDGE_BASE_TEMPLATES]).toBeTruthy();
      }
    }
  });

  test('resolves known packages and rejects unknown ids', () => {
    expect(getScenarioPackage('brand-shortfilm-remix')?.outputs.map(output => output.id)).toContain('finalVideo');
    expect(getScenarioPackage('marketing-growth')?.skillId).toBe('marketing-growth');
    expect(getScenarioPackage('missing-scenario')).toBeUndefined();
  });
});
