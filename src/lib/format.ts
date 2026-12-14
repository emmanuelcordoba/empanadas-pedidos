const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

const dateTime = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export const formatMoney = (n: number) => money.format(n);
export const formatDateTime = (d: Date) => dateTime.format(d);
export const orderCode = (id: number) => `#${String(id).padStart(3, "0")}`;
