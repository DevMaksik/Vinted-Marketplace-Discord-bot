import type { Logger } from "pino";
import type {
  MonitoringCycleResult,
  MonitoringService
} from "../../application/services/MonitoringService.js";
import type { SchedulerStateRepository } from "../../domain/repositories/SchedulerStateRepository.js";
import type { NotificationProvider } from "../../domain/types/notifications.js";

export type SchedulerSnapshot = {
  intervalMinutes: number;
  paused: boolean;
  running: boolean;
  lastCycleAt: Date | null;
  lastSuccessfulCycleAt: Date | null;
  nextCycleAt: Date | null;
  lastListingsFetched: number;
  lastProvidersChecked: number;
  lastNotificationsSent: number;
  consecutiveFailures: number;
};

export class Scheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private started = false;
  private lastManualRunAt: Date | null = null;

  public constructor(
    private readonly service: MonitoringService,
    private readonly stateRepository: SchedulerStateRepository,
    private readonly notificationProvider: NotificationProvider,
    private readonly defaultIntervalMinutes: number,
    private readonly jitterSeconds: number,
    private readonly logger: Logger
  ) {}

  public async start(): Promise<void> {
    this.started = true;
    const state = await this.stateRepository.getOrCreate(this.defaultIntervalMinutes);
    if (state.paused) {
      this.logger.info("Scheduler jest wstrzymany, cykle automatyczne nie beda uruchamiane.");
      return;
    }
    this.scheduleNext(1_000);
  }

  public stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.started = false;
  }

  public async pause(): Promise<void> {
    this.stop();
    await this.stateRepository.setPaused(true);
  }

  public async resume(): Promise<void> {
    await this.stateRepository.setPaused(false);
    if (!this.started) {
      this.started = true;
    }
    await this.scheduleNextCycleFromState();
  }

  public async setIntervalHours(hours: number): Promise<SchedulerSnapshot> {
    if (hours < 2 || hours > 4) {
      throw new Error("Interwal komendy musi miescic sie w zakresie od 2 do 4 godzin.");
    }
    await this.stateRepository.setIntervalMinutes(hours * 60);
    await this.scheduleNextCycleFromState();
    return this.getSnapshot();
  }

  public async runNow(): Promise<MonitoringCycleResult> {
    const now = new Date();
    if (this.running) {
      throw new Error("Cykl monitorowania juz trwa.");
    }
    if (this.lastManualRunAt && now.getTime() - this.lastManualRunAt.getTime() < 60_000) {
      throw new Error("Komenda uruchom-teraz jest ograniczona do jednego wywolania na minute.");
    }
    this.lastManualRunAt = now;
    return this.executeCycle();
  }

  public async getSnapshot(): Promise<SchedulerSnapshot> {
    const state = await this.stateRepository.getOrCreate(this.defaultIntervalMinutes);
    return {
      intervalMinutes: state.intervalMinutes,
      paused: state.paused,
      running: this.running,
      lastCycleAt: state.lastCycleAt,
      lastSuccessfulCycleAt: state.lastSuccessfulCycleAt,
      nextCycleAt: state.nextCycleAt,
      lastListingsFetched: state.lastListingsFetched,
      lastProvidersChecked: state.lastProvidersChecked,
      lastNotificationsSent: state.lastNotificationsSent,
      consecutiveFailures: state.consecutiveFailures
    };
  }

  private async scheduleNextCycleFromState(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    const state = await this.stateRepository.getOrCreate(this.defaultIntervalMinutes);
    if (state.paused) {
      await this.stateRepository.setNextCycleAt(null);
      return;
    }
    this.scheduleNext(state.intervalMinutes * 60 * 1000);
  }

  private scheduleNext(delayMs: number): void {
    if (this.timer) clearTimeout(this.timer);
    const jitter =
      this.jitterSeconds > 0 ? Math.floor(Math.random() * this.jitterSeconds * 1000) : 0;
    const delay = delayMs + jitter;
    const nextCycleAt = new Date(Date.now() + delay);
    void this.stateRepository.setNextCycleAt(nextCycleAt);
    this.timer = setTimeout(() => {
      this.executeCycle().catch((error: unknown) => {
        this.logger.error({ error }, "Automatyczny cykl monitorowania zakonczyl sie bledem.");
      });
    }, delay);
  }

  private async executeCycle(): Promise<MonitoringCycleResult> {
    if (this.running) {
      throw new Error("Poprzedni cykl monitorowania nadal trwa.");
    }
    this.running = true;
    const cycle = await this.stateRepository.startCycle(new Date());
    try {
      const result = await this.service.runCycle();
      const state = await this.stateRepository.getOrCreate(this.defaultIntervalMinutes);
      const nextCycleAt = state.paused
        ? null
        : new Date(Date.now() + state.intervalMinutes * 60 * 1000 + this.nextJitterMs());
      await this.stateRepository.finishCycleSuccess(cycle.id, result, new Date(), nextCycleAt);
      this.logger.info(result, "Cykl monitorowania zakonczony.");
      if (!state.paused) {
        this.scheduleNext(state.intervalMinutes * 60 * 1000);
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nieznany blad cyklu.";
      const state = await this.stateRepository.getOrCreate(this.defaultIntervalMinutes);
      const nextCycleAt = state.paused
        ? null
        : new Date(Date.now() + state.intervalMinutes * 60 * 1000 + this.nextJitterMs());
      const updated = await this.stateRepository.finishCycleFailure(
        cycle.id,
        message,
        new Date(),
        nextCycleAt
      );
      this.logger.error({ error }, "Cykl monitorowania zakonczyl sie bledem.");
      if (updated.consecutiveFailures >= 3) {
        try {
          await this.notificationProvider.sendAdminAlert({
            title: "Seria bledow monitorowania",
            message: `Cykl monitorowania nie powiodl sie ${updated.consecutiveFailures} razy z rzedu. Ostatni blad: ${message}`,
            severity: "error"
          });
        } catch (alertError) {
          this.logger.error(
            { error: alertError },
            "Nie udalo sie wyslac alertu administracyjnego."
          );
        }
      }
      if (!state.paused) {
        this.scheduleNext(state.intervalMinutes * 60 * 1000);
      }
      throw error;
    } finally {
      this.running = false;
    }
  }

  private nextJitterMs(): number {
    return this.jitterSeconds > 0 ? Math.floor(Math.random() * this.jitterSeconds * 1000) : 0;
  }
}
