import type { MessageKey } from "@/lib/i18n";

/** Подписи типов площадок. Отдельный файл, чтобы клиент не тянул веса моделей. */
export const VENUE_LABEL: Record<string, MessageKey> = {
  cafe: "venueTypeCafe", restaurant: "venueTypeRestaurant", bar: "venueTypeBar", loft: "venueTypeLoft", anticafe: "venueTypeAnticafe",
  library: "venueTypeLibrary", park: "venueTypePark", nature: "venueTypeNature", coworking: "venueTypeCoworking", home: "venueTypeHome",
};

export const SLOT_LABEL: Record<string, MessageKey> = {
  TITLE: "mlFieldTitle", DATE: "mlFieldDate", TIME: "mlFieldTime", PLACE: "mlFieldPlace", GUESTS: "mlFieldGuests", BUDGET: "mlFieldBudget", DRESS: "mlFieldDress",
};
