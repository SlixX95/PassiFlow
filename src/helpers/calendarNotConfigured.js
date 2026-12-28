const CALENDAR_NOT_CONFIGURED = "calendar_not_configured";

// Thrown before a browser opens or a token request goes out, so neither ever
// carries client_id=undefined. The message is the code: the calendar IPC
// answers the renderer with a failure's message.
function calendarNotConfiguredError() {
  return Object.assign(new Error(CALENDAR_NOT_CONFIGURED), { code: CALENDAR_NOT_CONFIGURED });
}

module.exports = { CALENDAR_NOT_CONFIGURED, calendarNotConfiguredError };
