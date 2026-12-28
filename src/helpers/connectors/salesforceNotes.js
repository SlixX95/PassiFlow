const { LOCAL_CONNECTOR_OWNER_ID } = require("./localConnectorScope");

function createSalesforceNoteReader({ database, getAccountId }) {
  return function getSalesforceNote(noteId, ownerAccountId) {
    // The connector login and local note database must still belong to the
    // owner that began the action, including across awaits in the connector.
    // The device's own logins go with a database no account is active in.
    const databaseAccountId = ownerAccountId === LOCAL_CONNECTOR_OWNER_ID ? null : ownerAccountId;
    if (
      !ownerAccountId ||
      ownerAccountId !== getAccountId() ||
      databaseAccountId !== (database.activeAccountId ?? null)
    )
      return null;
    return database.getNote(noteId);
  };
}

module.exports = { createSalesforceNoteReader };
