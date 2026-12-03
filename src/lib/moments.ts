export const moments = { gold: "黄金时刻", blue: "蓝调时刻" } as const;
export type Moment = keyof typeof moments;
const codes = { gold: "odyssey:moment:gold", blue: "odyssey:moment:blue" };

export function momentOf(tags: readonly string[] = []): Moment | undefined {
  if (tags.includes(codes.gold)) return "gold";
  if (tags.includes(codes.blue)) return "blue";
}

export function momentTags(moment?: Moment, tags: readonly string[] = []) {
  const other = tags.filter(tag => tag !== codes.gold && tag !== codes.blue);
  return moment ? [...other, codes[moment]] : other;
}

export function momentPriority(tags: readonly string[] = []) {
  const moment = momentOf(tags);
  return moment === "gold" ? 0 : moment === "blue" ? 1 : 2;
}
