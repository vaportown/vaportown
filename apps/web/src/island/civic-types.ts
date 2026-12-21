// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const colonyNames = ["Weavers", "Lanterns", "Gardeners", "Collectors", "Performers"];
export const launchPower = 16 * 58;
export interface CivicPolicy {
  tempo: 1 | 4 | 16;
  housing: number;
  crews: number;
  reserve: boolean;
  expand: boolean;
  fare: number;
  priority: "balanced" | "transit" | "freight";
}

export const firstPolicy: CivicPolicy = {
  tempo: 4, housing: 75, crews: 4, reserve: true, expand: true, fare: 12, priority: "balanced",
};

export function validPolicy(p: CivicPolicy): boolean {
  return !!p && typeof p === "object" && Object.keys(p).length === Object.keys(firstPolicy).length &&
    [1, 4, 16].includes(p.tempo) && Number.isInteger(p.housing) && p.housing >= 0 && p.housing <= 100 &&
    Number.isInteger(p.crews) && p.crews >= 1 && p.crews <= 8 &&
    typeof p.reserve === "boolean" && typeof p.expand === "boolean" &&
    Number.isInteger(p.fare) && p.fare >= 1 && p.fare <= 60 && ["balanced", "transit", "freight"].includes(p.priority);
}

export interface CivicEnv {
  housing: number;
  jobs: number;
  open: number;
  routes: number;
  stock: number;
  power: number;
  storm: number;
  built: number;
  bay?: number;
}

export interface CivicReport {
  day: number;
  population: number;
  households: number;
  served: number;
  waiting: number;
  births: number;
  deaths: number;
  jobs: number;
  employed: number;
  rent: number;
  kits: number;
  grid: number;
  freight: number;
  launches: number;
  returns: number;
  station: number;
  flights?: { id: number; age: number; lunar: boolean; passenger: boolean; docked: boolean }[];
  homes?: number;
  commuters?: number;
  fogDays?: number;
  drones: number;
  colonies: number;
  lunar?: number;
  flocks?: { district: number; pulse: number; spacing: number; battery: number; role?: number; members?: number }[];
  taxis: number;
  taxiShifts?: number;
  fog: boolean;
  pressure: number;
  demand: number;
  launchTick: number;
  goal: number;
  reason: string;
  person: {
    pose?: "walk" | "work" | "rest" | "ferry" | "orbit";
    name: string; age: number; activity: string; home: number; work: number;
    district: number; balance: number; family: string; wage: number;
  };
  events: {day: number; text: string}[];
  districts: {population: number; jobs: number; waiting: number}[];
}
