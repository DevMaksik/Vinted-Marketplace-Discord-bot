import type { SchedulerState } from "@prisma/client";
import type { MonitoringCycleResult } from "../../application/services/MonitoringService.js";

export type MonitoringCycleStatus = "running" | "success" | "failed";

export type MonitoringCycleRecord = {
  id: string;
  startedAt: Date;
  finishedAt: Date | null;
  status: string;
  providersChecked: number;
  listingsFetched: number;
  notificationsSent: number;
  warningsJson: string;
  errorMessage: string | null;
};

export interface SchedulerStateRepository {
  getOrCreate(defaultIntervalMinutes: number): Promise<SchedulerState>;
  setIntervalMinutes(intervalMinutes: number): Promise<SchedulerState>;
  setPaused(paused: boolean): Promise<SchedulerState>;
  setNextCycleAt(nextCycleAt: Date | null): Promise<SchedulerState>;
  startCycle(startedAt: Date): Promise<MonitoringCycleRecord>;
  finishCycleSuccess(
    cycleId: string,
    result: MonitoringCycleResult,
    finishedAt: Date,
    nextCycleAt: Date | null
  ): Promise<SchedulerState>;
  finishCycleFailure(
    cycleId: string,
    errorMessage: string,
    finishedAt: Date,
    nextCycleAt: Date | null
  ): Promise<SchedulerState>;
}
