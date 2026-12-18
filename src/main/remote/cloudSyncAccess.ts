import { AccountTier } from '../../shared/auth/constants';

const PRO_REQUIRED = 'CLOUD_SYNC_PRO_REQUIRED';
const PROFILE_PATHS = new Set(['/api/user/profile', '/api/user/profile-summary', '/api/user/quota']);

/** Only a live account response can authorize transport. Local ownership is independent. */
export class CloudSyncAccess {
  private granted = false;
  private sequence = 0;
  private applied = 0;

  constructor(private readonly onChange: () => void) {}

  get entitled(): boolean { return this.granted; }

  reset(): void {
    this.applied = ++this.sequence;
    this.granted = false;
  }

  private set(value: boolean): void {
    if (value === this.granted) return;
    this.granted = value;
    this.onChange();
  }

  acceptLogin(user: Record<string, unknown>, quota: Record<string, unknown>): void {
    this.applied = ++this.sequence;
    this.set(user.tier === AccountTier.Pro && quota.cloudSyncEntitled !== false);
  }

  /** Ignore delayed responses from a previous account or a request made before revocation. */
  async observe(url: string, request: () => Promise<Response>): Promise<Response> {
    const path = new URL(url).pathname;
    const profile = PROFILE_PATHS.has(path);
    if (!profile && !path.startsWith('/api/remote/')) return request();
    const sequence = ++this.sequence;
    const response = await request();
    if (profile ? !response.ok : response.status !== 403) return response;
    const body = await response.clone().json().catch((): null => null);
    if (sequence < this.applied) return response;
    if (profile && body?.code === 0 && body.data) {
      this.applied = sequence;
      this.set(body.data.tier === AccountTier.Pro && body.data.cloudSyncEntitled !== false);
    } else if (!profile && body?.data?.reason === PRO_REQUIRED) {
      this.applied = ++this.sequence;
      this.set(false);
    }
    return response;
  }
}
