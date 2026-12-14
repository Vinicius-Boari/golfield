import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireDashboardAuth } from "./dashboard-auth";
import { scheduleSchema } from "./whatsapp-schedule";

const idSchema = z.object({ id: z.string().uuid() });

export const listWhatsappReportSheets = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { fetchSheets } = await import("./sheets.server");
    return fetchSheets();
  });

export const listWhatsappSchedules = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async ({ context }) => {
    const { listSchedules } = await import("./whatsapp.server");
    return listSchedules(context);
  });

export const saveWhatsappSchedule = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => scheduleSchema.and(z.object({ id: z.string().uuid().optional() })).parse(d))
  .handler(async ({ data, context }) => {
    const { saveSchedule } = await import("./whatsapp.server");
    return saveSchedule(context, data);
  });

export const setWhatsappScheduleActive = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.extend({ active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { setScheduleActive } = await import("./whatsapp.server");
    return setScheduleActive(context, data.id, data.active);
  });

export const deleteWhatsappSchedule = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { removeSchedule } = await import("./whatsapp.server");
    return removeSchedule(context, data.id);
  });

export const sendWhatsappScheduleNow = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { sendScheduleNow } = await import("./whatsapp.server");
    return sendScheduleNow(context, data.id);
  });

export const resendWhatsappMessage = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { resendUnconfirmed } = await import("./whatsapp.server");
    return resendUnconfirmed(context, data.id);
  });

// ---- Linked device (QR Code). Only the session state reaches the browser, never the Z-API credentials.

export const getWhatsappDevice = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { deviceState } = await import("./zapi.server");
    return deviceState();
  });

export const prepareWhatsappDevice = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { prepareDevice } = await import("./zapi.server");
    return prepareDevice();
  });

export const getWhatsappDeviceQr = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { deviceQr } = await import("./zapi.server");
    return deviceQr();
  });

export const restartWhatsappDevice = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { restartDevice } = await import("./zapi.server");
    return restartDevice();
  });
