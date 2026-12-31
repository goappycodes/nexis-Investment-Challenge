"use client";

import { AnimatePresence, motion } from "motion/react";
import type { AppState } from "@/lib/data/types";
import { formatAgo } from "@/lib/format";
import { Avatar } from "./ui";

export function ActivityFeed({ state, limit = 14, dark = false, highlight }: { state: AppState; limit?: number; dark?: boolean; highlight?: string }) {
  const byId = new Map(state.students.map((s) => [s.id, s]));
  const items = state.activity.slice(0, limit);
  if (!items.length) return <p className={`py-6 text-center text-sm ${dark ? "text-white/50" : "text-muted"}`}>No activity yet.</p>;
  return (
    <ul className="space-y-1">
      <AnimatePresence initial={false}>
        {items.map((a) => {
          const s = byId.get(a.studentId);
          if (!s) return null;
          return (
            <motion.li
              key={a.id}
              layout
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className={`flex items-start gap-3 rounded-xl px-2 py-2 ${a.studentId === highlight ? (dark ? "bg-white/5" : "bg-paper-2") : ""}`}
            >
              <span className="relative">
                <Avatar name={s.name} hue={s.hue} size={32} />
                <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-surface text-[9px] shadow">{a.icon}</span>
              </span>
              <div className="min-w-0 flex-1 text-sm leading-snug">
                <span className="font-semibold">{s.name.split(" ")[0]}</span> <span className={dark ? "text-white/65" : "text-ink-2"}>{a.text}</span>
                <div className={`text-[11px] ${dark ? "text-white/40" : "text-muted"}`}>{formatAgo(a.at)}</div>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
