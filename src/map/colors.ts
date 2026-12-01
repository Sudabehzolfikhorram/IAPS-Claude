/** One stable color per commodity, used when routes are colored by commodity and in the route list. */
export const COMM_COLORS = ["#7c4dff", "#e8590c", "#0ca678", "#1c7ed6", "#d6336c", "#f59f00", "#5c7cfa", "#2b8a3e", "#ae3ec9", "#495057", "#c2255c"];
export const commColor = (list: string[], c: string) => COMM_COLORS[Math.max(0, list.indexOf(c)) % COMM_COLORS.length];
