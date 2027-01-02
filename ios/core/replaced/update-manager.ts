/** Updates come from where the app was installed from (App Store, TestFlight or a new file), never from Aether itself. */
import type { UpdateStatus } from '@shared/types';
import { translator, type Translator } from '@shared/i18n';

export class UpdateManager {
  private status: UpdateStatus = { state: 'idle' };
  constructor(
    private readonly onChange: (status: UpdateStatus) => void,
    private readonly tr: () => Translator = () => translator('en'),
  ) {}
  get current(): UpdateStatus {
    return this.status;
  }
  check(): Promise<UpdateStatus> {
    const { t } = this.tr();
    this.status = { state: 'unsupported', message: t('On iPhone a new version is installed the same way as this one was.') };
    this.onChange(this.status);
    return Promise.resolve(this.status);
  }
  download(): Promise<void> {
    return Promise.resolve();
  }
  install(): void {}
}
