/** One stable color per commodity, used when routes are colored by commodity and in the route list. */
export const COMM_COLORS = ["#7c4dff", "#e8590c", "#0ca678", "#1c7ed6", "#f59f00", "#5c7cfa", "#2b8a3e", "#0b7285", "#a0522d", "#495057", "#82c91e"];
export const commColor = (list: string[], c: string) => COMM_COLORS[Math.max(0, list.indexOf(c)) % COMM_COLORS.length];
