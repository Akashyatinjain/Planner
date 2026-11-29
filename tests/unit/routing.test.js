import { describe, it, expect } from "vitest";
import { optimizeDayActivities } from "@/lib/routing";

describe("2-opt route optimization engine", () => {
  it("improves a zig-zag route and keeps locked activities in place", async () => {
    const zigZagStops = [
      { id: "a", title: "Start", latitude: 28.6, longitude: 77.2, isLocked: true },
      { id: "b", title: "Far North", latitude: 28.9, longitude: 77.2, isLocked: false },
      { id: "c", title: "Near Start", latitude: 28.62, longitude: 77.21, isLocked: false },
      { id: "d", title: "Mid North", latitude: 28.75, longitude: 77.2, isLocked: false },
    ];

    const result = await optimizeDayActivities(zigZagStops, { mode: "DRIVING" });
    expect(result.orderedActivities[0].id).toBe("a");
    expect(result.optimizedDistanceKm).toBeLessThan(result.originalDistanceKm);
    expect(result.distanceSavedKm).toBeGreaterThan(0);
    expect(result.isApproximate).toBe(true);
  });
});
