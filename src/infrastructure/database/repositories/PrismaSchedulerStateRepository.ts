import type { PrismaClient, SchedulerState } from "@prisma/client";
import type {
  MonitoringCycleRecord,
  SchedulerStateRepository
} from "../../../domain/repositories/SchedulerStateRepository.js";
import type { MonitoringCycleResult } from "../../../application/services/MonitoringService.js";

export class PrismaSchedulerStateRepository implements SchedulerStateRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async getOrCreate(defaultIntervalMinutes: number): Promise<SchedulerState> {
    return this.prisma.schedulerState.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        intervalMinutes: defaultIntervalMinutes,
        updatedAt: new Date()
      }
    });
  }

  public async setIntervalMinutes(intervalMinutes: number): Promise<SchedulerState> {
    return this.prisma.schedulerState.upsert({
      where: { id: "default" },
      update: { intervalMinutes },
      create: { id: "default", intervalMinutes, updatedAt: new Date() }
    });
  }

  public async setPaused(paused: boolean): Promise<SchedulerState> {
    return this.prisma.schedulerState.upsert({
      where: { id: "default" },
      update: paused ? { paused, nextCycleAt: null } : { paused },
      create: { id: "default", paused, updatedAt: new Date() }
    });
  }

  public async setNextCycleAt(nextCycleAt: Date | null): Promise<SchedulerState> {
    return this.prisma.schedulerState.upsert({
      where: { id: "default" },
      update: { nextCycleAt },
      create: { id: "default", nextCycleAt, updatedAt: new Date() }
    });
  }

  public async startCycle(startedAt: Date): Promise<MonitoringCycleRecord> {
    const cycle = await this.prisma.monitoringCycle.create({
      data: {
        startedAt,
        status: "running"
      }
    });
    await this.prisma.schedulerState.upsert({
      where: { id: "default" },
      update: { lastCycleAt: startedAt },
      create: { id: "default", lastCycleAt: startedAt, updatedAt: new Date() }
    });
    return cycle;
  }

  public async finishCycleSuccess(
    cycleId: string,
    result: MonitoringCycleResult,
    finishedAt: Date,
    nextCycleAt: Date | null
  ): Promise<SchedulerState> {
    return this.prisma.$transaction(async (tx) => {
      await tx.monitoringCycle.update({
        where: { id: cycleId },
        data: {
          finishedAt,
          status: "success",
          providersChecked: result.providersChecked,
          listingsFetched: result.listingsFetched,
          notificationsSent: result.notificationsSent,
          warningsJson: JSON.stringify(result.warnings)
        }
      });
      return tx.schedulerState.update({
        where: { id: "default" },
        data: {
          lastSuccessfulCycleAt: finishedAt,
          nextCycleAt,
          lastProvidersChecked: result.providersChecked,
          lastListingsFetched: result.listingsFetched,
          lastNotificationsSent: result.notificationsSent,
          lastWarningsJson: JSON.stringify(result.warnings),
          consecutiveFailures: 0
        }
      });
    });
  }

  public async finishCycleFailure(
    cycleId: string,
    errorMessage: string,
    finishedAt: Date,
    nextCycleAt: Date | null
  ): Promise<SchedulerState> {
    return this.prisma.$transaction(async (tx) => {
      await tx.monitoringCycle.update({
        where: { id: cycleId },
        data: {
          finishedAt,
          status: "failed",
          errorMessage: errorMessage.slice(0, 1000)
        }
      });
      const state = await tx.schedulerState.findUnique({ where: { id: "default" } });
      const consecutiveFailures = (state?.consecutiveFailures ?? 0) + 1;
      return tx.schedulerState.upsert({
        where: { id: "default" },
        update: {
          nextCycleAt,
          consecutiveFailures
        },
        create: {
          id: "default",
          nextCycleAt,
          consecutiveFailures,
          updatedAt: new Date()
        }
      });
    });
  }
}
