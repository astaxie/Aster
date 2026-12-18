import {
  ArrowRightIcon, BoltIcon, ClockIcon, ComputerDesktopIcon, DevicePhoneMobileIcon,
  SparklesIcon, TableCellsIcon,
} from '@heroicons/react/24/outline';
import { CheckCircleIcon } from '@heroicons/react/24/solid';

import flight from '../../assets/login-showcase/first-flight.webp';
import { i18nService } from '../../services/i18n';

const features = [
  { icon: BoltIcon, title: 'firstRunPerformance', detail: 'firstRunPerformanceDetail', color: 'bg-blue-50 text-blue-600' },
  { icon: SparklesIcon, title: 'firstRunSkills', detail: 'firstRunSkillsDetail', color: 'bg-violet-50 text-violet-600' },
  { icon: ClockIcon, title: 'firstRunAlwaysOn', detail: 'firstRunAlwaysOnDetail', color: 'bg-amber-50 text-amber-700' },
  { icon: DevicePhoneMobileIcon, title: 'firstRunDevices', detail: 'firstRunDevicesDetail', color: 'bg-teal-50 text-teal-700' },
] as const;

export function FirstRunStory() {
  const t = i18nService.t.bind(i18nService);
  return (
    <figure className="first-run-story" aria-label={t('firstRunExample')}>
      <img className="absolute inset-0 h-full w-full object-cover" src={flight} alt="" draggable={false} />
      <div className="first-run-message first-run-request">
        <p className="first-run-sender"><DevicePhoneMobileIcon aria-hidden="true" />{t('firstRunPhoneRequest')}</p>
        <p>{t('firstRunReportPrompt')}</p>
      </div>
      <div className="first-run-message first-run-reply">
        <p className="first-run-sender"><ComputerDesktopIcon aria-hidden="true" />{t('firstRunComputerResult')}</p>
        <p className="flex items-center gap-2 font-medium">
          <TableCellsIcon className="h-5 w-5 text-emerald-700" aria-hidden="true" />
          {t('firstRunReportFile')}
          <CheckCircleIcon className="ml-3 h-5 w-5 text-emerald-600" aria-hidden="true" />
        </p>
      </div>
    </figure>
  );
}

export function FirstRunWelcome({ onStart }: { onStart: () => void }) {
  const t = i18nService.t.bind(i18nService);
  return (
    <>
      <h1 className="first-run-heading flex items-center font-semibold">
        <img src="logo.png" width={50} height={50} alt="" draggable={false} />
        {t('firstRunWelcomeTitle')}
      </h1>
      <ul className="first-run-features">
        {features.map(({ icon: Icon, title, detail, color }) => (
          <li key={title} className="flex items-center gap-4">
            <span className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl ' + color}>
              <Icon aria-hidden="true" strokeWidth={1.8} />
            </span>
            <div>
              <h2 className="font-semibold">{t(title)}</h2>
              <p>{t(detail)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="login-first-run-actions">
        <button className="login-first-run-primary" type="button" onClick={onStart}>
          {t('firstRunLoginStart')}<ArrowRightIcon aria-hidden="true" />
        </button>
        <p className="login-first-run-note text-center">{t('firstRunBrowserHandoffHint')}</p>
      </div>
    </>
  );
}
