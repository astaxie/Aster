import { ArrowRightIcon, BoltIcon, ClockIcon, DevicePhoneMobileIcon, SparklesIcon } from '@heroicons/react/24/outline';

import cafe from '../../assets/first-run/cafe.webp';
import host from '../../assets/first-run/host.webp';
import social from '../../assets/first-run/social.webp';
import splash from '../../assets/first-run/splash.webp';
import { i18nService } from '../../services/i18n';

const workflows = [
  { image: splash, title: 'firstRunVideo', detail: 'firstRunVideoDetail' },
  { image: host, title: 'firstRunStudio', detail: 'firstRunStudioDetail' },
  { image: social, title: 'firstRunSocial', detail: 'firstRunSocialDetail' },
  { image: cafe, title: 'firstRunGrowth', detail: 'firstRunGrowthDetail' },
] as const;

const features = [
  { icon: BoltIcon, title: 'firstRunPerformance', detail: 'firstRunPerformanceDetail', color: 'bg-blue-50 text-blue-600' },
  { icon: SparklesIcon, title: 'firstRunSkills', detail: 'firstRunSkillsDetail', color: 'bg-violet-50 text-violet-600' },
  { icon: ClockIcon, title: 'firstRunAlwaysOn', detail: 'firstRunAlwaysOnDetail', color: 'bg-amber-50 text-amber-700' },
  { icon: DevicePhoneMobileIcon, title: 'firstRunDevices', detail: 'firstRunDevicesDetail', color: 'bg-teal-50 text-teal-700' },
] as const;

export function FirstRunStory() {
  const t = i18nService.t.bind(i18nService);
  return (
    <ul className="first-run-story" aria-label={t('firstRunExample')}>
      {workflows.map(({ image, title, detail }) => (
        <li key={title}>
          <img src={image} alt="" draggable={false} />
          <div>
            <h2 className="font-semibold">{t(title)}</h2>
            <p>{t(detail)}</p>
          </div>
        </li>
      ))}
    </ul>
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
