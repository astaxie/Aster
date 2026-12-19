import { ArrowRightIcon, ChevronRightIcon, ClockIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { ScheduledTaskDataStatus } from '../../../scheduledTask/constants';
import { getAllBuiltinShowcaseExamples } from '../../../shared/homeShowcase/catalogs';
import type { HomeShowcaseExample } from '../../../shared/homeShowcase/constants';
import { i18nService } from '../../services/i18n';
import type { RootState } from '../../store';
import { createTaskFromTemplate, selectTask } from '../../store/slices/scheduledTaskSlice';
import {
  SCHEDULED_TASK_TEMPLATES,
  ScheduledTaskTemplateId,
  templateIconComponents,
} from '../scheduledTasks/taskTemplates';
import { formatDateTimeMinute, getTaskDisplayStatus, getUpcomingTask, TaskDisplayStatus } from '../scheduledTasks/utils';
import { ShowcaseCardThumbnail } from './ShowcasePreviewCard';

const examples = getAllBuiltinShowcaseExamples();
const picks = [
  { id: 'marketing-local-shop-video', title: 'homeCategoryMarketing', detail: 'homeCategoryMarketingSub' },
  { id: 'data-store-sales', title: 'coworkHomeSales', detail: 'coworkHomeSalesDetail' },
  { id: 'research-industry-landscape', title: 'coworkHomeResearch', detail: 'coworkHomeResearchDetail' },
  { id: 'doc-meeting-minutes', title: 'coworkHomeMinutes', detail: 'coworkHomeMinutesDetail' },
  { id: 'ppt-tpl-dark-keynote', title: 'coworkHomeSlides', detail: 'coworkHomeSlidesDetail' },
].map(pick => ({ ...pick, example: examples.find(example => example.id === pick.id) }));

const templates = SCHEDULED_TASK_TEMPLATES.filter(template =>
  template.id === ScheduledTaskTemplateId.StockWatch
  || template.id === ScheduledTaskTemplateId.TechBriefing
  || template.id === ScheduledTaskTemplateId.WeeklyReport,
);
const linkClass = 'inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-secondary hover:bg-surface-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary';
const taskClass = 'flex min-w-0 items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-primary';

function ScheduledShortcuts({ onOpen }: { onOpen: () => void }) {
  const dispatch = useDispatch();
  const tasks = useSelector((state: RootState) => state.scheduledTask.tasks);
  const task = useMemo(() => getUpcomingTask(tasks), [tasks]);
  const status = useSelector((state: RootState) => state.scheduledTask.taskListStatus);
  const t = (key: string) => i18nService.t(key);
  const openTask = (id: string | null) => {
    dispatch(selectTask(id));
    onOpen();
  };

  return (
    <section aria-labelledby="home-schedule-title" className="mt-6 [@media(max-height:760px)]:mt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
        <h3 id="home-schedule-title" className="font-semibold text-foreground">{t('coworkHomeAssistant')}</h3>
        <button type="button" className={linkClass} onClick={() => openTask(null)}>
          {t('coworkHomeScheduleManage')} <ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
      {status !== ScheduledTaskDataStatus.Ready ? (
        <p role="status" className="flex min-h-16 items-center text-sm text-secondary">
          {t(status === ScheduledTaskDataStatus.Error ? 'scheduledTasksLoadFailed' : 'scheduledTasksLoading')}
        </p>
      ) : task ? (
        <button type="button" className={taskClass + ' w-full'} onClick={() => openTask(task.id)}>
          <ClockIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{task.name}</span>
            <span className="block text-xs text-secondary">
              {getTaskDisplayStatus(task) === TaskDisplayStatus.Running || task.state.nextRunAtMs === null
                ? t('scheduledTasksStatusRunning')
                : t('scheduledTasksNextRun') + ' · ' + formatDateTimeMinute(new Date(task.state.nextRunAtMs))}
            </span>
          </span>
          <ArrowRightIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
        </button>
      ) : (
        <div className="grid grid-cols-3 gap-3 [@container_(max-width:659px)]:grid-cols-1">
          {templates.map(template => {
            const Icon = templateIconComponents[template.icon];
            return (
              <button key={template.id} type="button" className={taskClass} onClick={() => {
                dispatch(createTaskFromTemplate(template.id));
                onOpen();
              }}>
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{t(template.titleKey)}</span>
                  <span className="block text-xs tabular-nums text-secondary">{t(template.scheduleLabelKey)}</span>
                </span>
                <PlusIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-xs leading-relaxed text-secondary">{t('coworkHomeScheduleHint')}</p>
    </section>
  );
}

interface HomeShortcutsProps {
  onExample: (example: HomeShowcaseExample) => void;
  onExplore: () => void;
  onShowScheduledTasks?: () => void;
  onShowMarketplace?: () => void;
}

export default function HomeShortcuts({ onExample, onExplore, onShowScheduledTasks, onShowMarketplace }: HomeShortcutsProps) {
  const t = (key: string) => i18nService.t(key);
  return (
    <div data-skin-quick-actions="true" className="w-full [container-type:inline-size]">
      <section aria-labelledby="home-skills-title">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-2">
          <h3 id="home-skills-title" className="font-semibold text-foreground">{t('coworkHomePicks')}</h3>
          <div className="flex items-center gap-1">
            <button type="button" className={linkClass} onClick={onExplore}>{t('coworkHomeExamples')}</button>
            {onShowMarketplace && (
              <button type="button" className={linkClass} onClick={onShowMarketplace}>
                {t('coworkHomeSkillLibrary')} <ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-3 [@container_(max-width:799px)]:grid-cols-4 [@container_(max-width:599px)]:grid-cols-2">
          {picks.map(({ id, title, detail, example }) => example && (
            <button
              key={id}
              type="button"
              data-showcase-example={id}
              onClick={() => onExample(example)}
              className="group flex min-w-0 flex-col items-start gap-2 rounded-2xl text-left focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-background [@container_(max-width:599px)]:flex-row [@container_(max-width:599px)]:items-center"
            >
              <div className="w-full shrink-0 [@container_(max-width:599px)]:w-20 [@container_(max-width:459px)]:hidden">
                <ShowcaseCardThumbnail example={example} />
              </div>
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-snug text-foreground">{t(title)}</span>
                <span className="mt-0.5 block text-xs leading-snug text-secondary">{t(detail)}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      {onShowScheduledTasks && <ScheduledShortcuts onOpen={onShowScheduledTasks} />}
    </div>
  );
}
