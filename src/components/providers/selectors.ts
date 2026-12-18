"use client";

import { useMemo } from "react";
import { rankings } from "@/lib/data/engine";
import type { AppState, ValuePoint } from "@/lib/data/types";
import { leagueFor, levelInfo } from "@/lib/game/levels";
import { useApp } from "./app";

const DAY = 86_400_000;

function valueAt(points: ValuePoint[] | undefined, t: number) {
  if (!points?.length) return null;
  let v: number | null = null;
  for (const p of points) {
    if (p.t > t) break;
    v = p.v;
  }
  return v ?? points[0].v;
}

/** Leaderboard rows with 24h rank movement, league and level. */
export function useRankings() {
  const { state, quotes, ready } = useApp();
  return useMemo(() => {
    if (!ready || !state) return null;
    return computeRankings(state, quotes);
  }, [state, quotes, ready]);
}

export function computeRankings(state: AppState, quotes: Parameters<typeof rankings>[1]) {
  const rows = rankings(state, quotes);
  const dayAgo = Date.now() - DAY;
  const prev = rows
    .map((r) => ({ id: r.student.id, v: valueAt(state.history[r.student.id], dayAgo) ?? r.summary.totalValue }))
    .sort((a, b) => b.v - a.v);
  const prevRank = new Map(prev.map((p, i) => [p.id, i + 1]));
  return rows.map((r) => {
    const g = state.game[r.student.id];
    const xp = g?.xp ?? 0;
    const v24 = valueAt(state.history[r.student.id], dayAgo);
    return {
      ...r,
      xp,
      level: levelInfo(xp),
      streak: g?.streak ?? 0,
      badges: Object.keys(g?.achievements ?? {}).length,
      league: leagueFor(r.rank, rows.length),
      move: (prevRank.get(r.student.id) ?? r.rank) - r.rank,
      change24h: v24 ? r.summary.totalValue - v24 : 0,
      change24hPct: v24 ? ((r.summary.totalValue - v24) / v24) * 100 : 0,
    };
  });
}

export type RankRow = NonNullable<ReturnType<typeof useRankings>>[number];

/** The signed-in student's full picture. */
export function useMe() {
  const { session, state } = useApp();
  const rows = useRankings();
  return useMemo(() => {
    if (session?.role !== "student" || !rows || !state) return null;
    const row = rows.find((r) => r.student.id === session.studentId);
    if (!row) return null;
    return {
      ...row,
      game: state.game[row.student.id],
      history: state.history[row.student.id] ?? [],
      total: rows.length,
    };
  }, [session, rows, state]);
}
